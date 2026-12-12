import { useState, useEffect, useRef, type ChangeEvent, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAppSelector } from "../reduxStore";
import { Alert } from "react-bootstrap";
import { FaComments, FaUserLock } from "react-icons/fa";
import {
    useGetGroupsQuery,
    useCreateGroupMutation,
    useDeleteGroupHistoryMutation,
    useSendMessageToGroupMutation
} from "../slices/groupsApiSlice";
import {
    useDeleteMessagesMutation,
    useGetMessagesQuery,
    useSendMessageMutation
} from "../slices/messagesApiSlice";
import { useGetFriendsQuery } from "../slices/friendsApiSlice";

import ChatHeader from "../components/ChatHeader";
import ChatSidebar from "../components/ChatSidebar";
import MessageList from "../components/MessageList";
import MessageComposer from "../components/MessageComposer";
import NewChatModal from "../components/NewChatModal";
import NewGroupModal from "../components/NewGroupModal";
import { useSocketEvent } from "../hooks/useSocket";
import { getErrorMessage } from "../utils/errorMessage";
import type {
    ChatMessage,
    ChatType,
    Group,
    RecipientInfo,
    UserSummary
} from "../types";

// Adds a saved message unless it is already shown. The sender gets each message
// twice (the API response and the socket broadcast), so this dedupes by _id.
function appendUnique(messages: ChatMessage[], msg: ChatMessage): ChatMessage[] {
    if (msg._id && messages.some((m) => m._id === msg._id)) {
        return messages;
    }
    return [...messages, msg];
}

const ChatPage = () => {
    const { userInfo } = useAppSelector((state) => state.auth);
    const [message, setMessage] = useState("");
    const [selectedRecipient, setSelectedRecipient] = useState("");
    const [chatType, setChatType] = useState<ChatType>("");
    const [recipientInfo, setRecipientInfo] = useState<RecipientInfo | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [recipients, setRecipients] = useState<string[]>([]);
    const [groups, setGroups] = useState<Group[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);
    const [showNewRecipientModal, setShowNewRecipientModal] = useState(false);
    const [showNewGroupModal, setShowNewGroupModal] = useState(false);
    
    const messagesEndRef = useRef<HTMLDivElement>(null);

    // ProtectedRoute guarantees a logged-in user on this page
    const currentUser = userInfo!;

    const displayedMessages = selectedRecipient && chatType
        ? messages.filter((msg) => {
                if (chatType === "group") {
                    return msg.group === selectedRecipient || msg.recipientGroup === selectedRecipient;
                } else if (chatType === "direct") {
                    return (
                        (msg.recipient === selectedRecipient && msg.sender === currentUser.displayName) ||
                        (msg.sender === selectedRecipient && msg.recipient === currentUser.displayName)
                    );
                }
                return false;
          })
        : [];

    const { data: groupData, refetch: refetchGroups } = useGetGroupsQuery();
    const [createGroup] = useCreateGroupMutation();
    const [sendMessageToGroup] = useSendMessageToGroupMutation();
    const { data: messageData, refetch: refetchMessages } = useGetMessagesQuery(currentUser.displayName);
    const [sendMessage] = useSendMessageMutation();
    const [deleteDirectHistory] = useDeleteMessagesMutation();
    const [deleteGroupHistory] = useDeleteGroupHistoryMutation();

    // Socket handlers. They only use functional state updates, so they never act
    // on stale state; MessageList filters to the open conversation.
    const handleChatMessage = (msg: ChatMessage) => {
        setMessages((prevMessages) => appendUnique(prevMessages, msg));

        // Make sure the other participant is in the direct-message list
        const otherUser = msg.sender === currentUser.displayName ? msg.recipient : msg.sender;
        if (otherUser) {
            setRecipients((prevRecipients) =>
                prevRecipients.includes(otherUser) ? prevRecipients : [...prevRecipients, otherUser]
            );
        }
    };

    const handleGroupMessage = (msg: ChatMessage) => {
        setMessages((prevMessages) => appendUnique(prevMessages, msg));

        // A message from a group we don't know yet means someone just added us
        // to it (or created it with us), so reload the group list to show it.
        if (msg.recipientGroup && !groups.some((group) => group._id === msg.recipientGroup)) {
            refetchGroups();
        }
    };

    useSocketEvent("chat-message", handleChatMessage);
    useSocketEvent("group-message", handleGroupMessage);
    useSocketEvent("groups-updated", (event) => {
        if (
            (event.type === "removed" || event.type === "left") &&
            chatType === "group" &&
            selectedRecipient === event.groupId
        ) {
            closeChat();
        }
    });

    // You can only message friends, so new chats and groups are started with them
    const { data: friendsData } = useGetFriendsQuery();
    const friends: UserSummary[] = friendsData?.friends ?? [];
    const isFriend = (name: string) =>
        friends.some((friend) => friend.displayName.toLowerCase() === name.toLowerCase());

    // Open a direct chat requested by another page (e.g. "Message" on the
    // friends page), then clear the request so a refresh doesn't reopen it.
    const location = useLocation();
    const navigate = useNavigate();
    useEffect(() => {
        const state = location.state as { openDirect?: string; openGroup?: string } | null;
        if (state?.openDirect) {
            const target = state.openDirect;
            setSelectedRecipient(target);
            setChatType("direct");
            setRecipients((prevRecipients) =>
                prevRecipients.includes(target) ? prevRecipients : [...prevRecipients, target]
            );
        } else if (state?.openGroup) {
            setSelectedRecipient(state.openGroup);
            setChatType("group");
        } else {
            return;
        }
        navigate(location.pathname, { replace: true, state: null });
    }, [location.state, location.pathname, navigate]);

    useEffect(() => {
        if (groupData) {
            setGroups(groupData);
        }
    }, [groupData]);

    useEffect(() => {
        if (messageData) {
            setMessages(messageData);
        }
    }, [messageData]);

    // Load the user's conversations and groups (and reload after a rename)
    useEffect(() => {
        refetchMessages();
        refetchGroups();

        // Fetch messages to populate recipients
        fetch(`/api/messages/${currentUser.displayName}`)
            .then((response) => response.json())
            .then((data: ChatMessage[]) => {
                const newRecipients = new Set<string | undefined>();
                data.forEach((msg) => {
                    if (msg.sender !== currentUser.displayName) {
                        newRecipients.add(msg.sender);
                    }
                    if (msg.recipient !== currentUser.displayName) {
                        newRecipients.add(msg.recipient);
                    }
                });
                // Merge rather than replace, so a chat opened meanwhile (e.g. from
                // the friends page) stays in the list
                const fetched = [...newRecipients].filter((name): name is string => Boolean(name));
                setRecipients((prevRecipients) => [...new Set([...fetched, ...prevRecipients])]);
            })
            .catch((error) => console.error("Error fetching messages:", error));
    }, [currentUser.displayName, refetchMessages, refetchGroups]);

    // Load the open conversation. Responses that arrive after the user has
    // switched conversations are ignored, so they can't overwrite the new one.
    useEffect(() => {
        if (!selectedRecipient || !chatType) {
            setMessages([]);
            return;
        }

        let cancelled = false;
        const displayName = currentUser.displayName;

        if (chatType === "group") {
            fetch(`/api/groups/${selectedRecipient}/messages`)
                .then((response) => response.json())
                .then((data: ChatMessage[]) => {
                    if (!cancelled) setMessages(data);
                })
                .catch((error) => console.error("Error fetching group messages:", error));
        } else {
            fetch(`/api/messages/${displayName}`)
                .then((response) => response.json())
                .then((data: ChatMessage[]) => {
                    if (cancelled) return;
                    const filteredMessages = data.filter(
                        (msg) =>
                            (msg.recipient === selectedRecipient && msg.sender === displayName) ||
                            (msg.sender === selectedRecipient && msg.recipient === displayName)
                    );
                    setMessages(filteredMessages);

                    // Mark messages as seen
                    const unseenMessages = filteredMessages.filter((msg) => !msg.seen);
                    if (unseenMessages.length > 0) {
                        unseenMessages.forEach((msg) => (msg.seen = true));
                        fetch("/api/messages/seen", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ recipient: selectedRecipient })
                        });
                    }
                })
                .catch((error) => console.error("Error fetching messages:", error));
        }

        return () => {
            cancelled = true;
        };
    }, [selectedRecipient, chatType, currentUser.displayName]);

    // Load the header for the open conversation
    useEffect(() => {
        if (!selectedRecipient || !chatType) {
            setRecipientInfo(null);
            return;
        }

        if (chatType === "group") {
            const group = groups.find((g) => g._id === selectedRecipient);
            setRecipientInfo(group ? { displayName: group.name } : null);
            return;
        }

        let cancelled = false;
        fetch(`/api/users/user/${encodeURIComponent(selectedRecipient)}`)
            .then((response) => response.json())
            .then((data: UserSummary) => {
                if (cancelled) return;
                // The server sends the picture already base64-encoded
                const profilePicture = data.profilePicture
                    ? `data:${data.profilePicture.contentType};base64,${data.profilePicture.data}`
                    : undefined;
                setRecipientInfo({ displayName: data.displayName, profilePicture });
            })
            .catch((error) => console.error("Error fetching recipient info:", error));

        return () => {
            cancelled = true;
        };
    }, [selectedRecipient, chatType, groups]);

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    // Scroll only the message pane (scrolling the window would hide the navigation)
    const scrollToBottom = () => {
        const pane = messagesEndRef.current?.parentElement;
        if (!pane) return;
        if (typeof pane.scrollTo === "function") {
            pane.scrollTo({ top: pane.scrollHeight, behavior: "smooth" });
        } else {
            pane.scrollTop = pane.scrollHeight;
        }
    };

    // Event handlers
    const handleChange = (e: ChangeEvent<HTMLInputElement>) => setMessage(e.target.value);

    const openChat = (type: ChatType, id: string) => {
        if (type === chatType && id === selectedRecipient) return;
        setSelectedRecipient(id);
        setChatType(type);
        setError(null);
    };

    const closeChat = () => {
        setSelectedRecipient("");
        setChatType("");
        setRecipientInfo(null);
        setMessages([]);
    };

    const handleNewRecipientSubmit = (recipient: string) => {
        setSelectedRecipient(recipient);
        setChatType("direct");
        if (recipient) {
            setRecipients((prevRecipients) => [
                ...prevRecipients.filter((rec) => rec !== recipient),
                recipient
            ]);
        }
    };

    const handleNewGroupSubmit = async (groupName: string, groupUsers: UserSummary[]) => {
        try {
            const group = await createGroup({
                name: groupName,
                userIds: groupUsers.map((user) => user._id)
            }).unwrap();
            
            // Add the new group to the groups list
            setGroups((prevGroups) => [...prevGroups, group]);
            
            // Select the newly created group
            setSelectedRecipient(group._id);
            setChatType("group");
            
            // Clear any previous error
            setError(null);
        } catch (error) {
            console.error("Error creating group:", error);
            setError("Error creating group. Please try again.");
        }
    };

    // Messages are saved through the API first; the server then broadcasts the
    // saved copy to everyone else. Nothing is shown until it has been stored.
    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        if (message.trim() === "" || !selectedRecipient || !chatType || sending) {
            return;
        }

        setSending(true);
        try {
            const saved =
                chatType === "group"
                    ? await sendMessageToGroup({
                          groupId: selectedRecipient,
                          data: { message }
                      }).unwrap()
                    : await sendMessage({ text: message, recipient: selectedRecipient }).unwrap();

            setMessages((prevMessages) => appendUnique(prevMessages, saved));
            setMessage("");
            setError(null);

            if (chatType === "direct") {
                setRecipients((prevRecipients) =>
                    prevRecipients.includes(selectedRecipient)
                        ? prevRecipients
                        : [...prevRecipients, selectedRecipient]
                );
            }
        } catch (err) {
            // Keep the typed text so the user can retry
            console.error("Error sending message:", err);
            setError(getErrorMessage(err) ?? "Message could not be sent. Please try again.");
        } finally {
            setSending(false);
        }
    };

    const handleClearChat = () => setMessages([]);

    // Hides the open chat's history for this user only (direct or group). The
    // other participants keep their history, and new messages still arrive.
    const handleDeleteChat = async () => {
        if (!selectedRecipient || !chatType) return;

        try {
            if (chatType === "group") {
                await deleteGroupHistory(selectedRecipient).unwrap();
            } else {
                await deleteDirectHistory({ recipient: selectedRecipient }).unwrap();
                setRecipients((prevRecipients) =>
                    prevRecipients.filter((rec) => rec !== selectedRecipient)
                );
            }
            setMessages([]);
            setSelectedRecipient("");
            setChatType("");
            setError(null);
        } catch (err) {
            console.error("Error deleting chat history:", err);
            setError(getErrorMessage(err) ?? "Chat could not be deleted. Please try again.");
        }
    };

    const userPicture = currentUser.profilePicture
        ? `data:${currentUser.profilePicture.contentType};base64,${currentUser.profilePicture.data}`
        : null;
    const hasSelection = Boolean(selectedRecipient && chatType);

    return (
        <div className={`chat-layout ${hasSelection ? "has-selection" : ""}`}>
            <ChatSidebar
                currentUser={currentUser}
                currentUserPicture={userPicture}
                recipients={recipients}
                groups={groups}
                chatType={chatType}
                selectedRecipient={selectedRecipient}
                onSelectDirect={(name) => openChat("direct", name)}
                onSelectGroup={(groupId) => openChat("group", groupId)}
                onNewChat={() => setShowNewRecipientModal(true)}
                onNewGroup={() => setShowNewGroupModal(true)}
            />

            <section className="chat-main" aria-label="Conversation">
                {error && (
                    <Alert
                        variant="danger"
                        className="chat-alert py-2"
                        dismissible
                        onClose={() => setError(null)}>
                        {error}
                    </Alert>
                )}

                {hasSelection ? (
                    <>
                        <ChatHeader
                            recipientInfo={recipientInfo}
                            chatType={chatType}
                            conversationId={selectedRecipient}
                            onBack={closeChat}
                            onClearChat={handleClearChat}
                            onDeleteChat={handleDeleteChat}
                        />

                        <MessageList
                            displayedMessages={displayedMessages}
                            userInfo={currentUser}
                            messagesEndRef={messagesEndRef}
                            showSenders={chatType === "group"}
                        />

{chatType === "direct" && friendsData && !isFriend(selectedRecipient) ? (
                            <div className="composer-locked" role="status">
                                <FaUserLock aria-hidden="true" />
                                <span>
                                    You can only message friends.{" "}
                                    <Link to={`/u/${encodeURIComponent(selectedRecipient)}`}>
                                        View {recipientInfo?.displayName ?? selectedRecipient}&apos;s profile
                                    </Link>{" "}
                                    to send a friend request.
                                </span>
                            </div>
                        ) : (
                            <MessageComposer
                            value={message}
                            placeholder={
                                recipientInfo ? `Message ${recipientInfo.displayName}` : "Write a message"
                            }
                            sending={sending}
                            onChange={handleChange}
                            onSubmit={handleSubmit}
                        />
                        )}
                    </>
                ) : (
                    <div className="chat-empty">
                        <span className="chat-empty-icon">
                            <FaComments />
                        </span>
                        <h2>Pick a conversation</h2>
                        <p>
                            Choose a chat from the list, or start a new one with the + buttons next to
                            Direct messages and Groups.
                        </p>
                    </div>
                )}
            </section>

            <NewChatModal
                show={showNewRecipientModal}
                onHide={() => setShowNewRecipientModal(false)}
                onSubmit={handleNewRecipientSubmit}
                allUsers={friends}
                userInfo={userInfo}
            />

            <NewGroupModal
                show={showNewGroupModal}
                onHide={() => setShowNewGroupModal(false)}
                onSubmit={handleNewGroupSubmit}
                allUsers={friends}
                userInfo={userInfo}
            />
        </div>
    );
};

export default ChatPage;
