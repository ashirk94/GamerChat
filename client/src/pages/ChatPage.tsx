import { useState, useEffect, useRef, type ChangeEvent, type FormEvent } from "react";
import { useAppSelector } from "../reduxStore";
import { Container, Form, Button, InputGroup } from "react-bootstrap";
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

import ChatHeader from "../components/ChatHeader";
import ChatControls from "../components/ChatControls";
import MessageList from "../components/MessageList";
import NewChatModal from "../components/NewChatModal";
import NewGroupModal from "../components/NewGroupModal";
import { useSocket } from "../hooks/useSocket";
import { getErrorMessage } from "../utils/errorMessage";
import type {
    ChatMessage,
    ChatType,
    Group,
    RecipientInfo,
    UserSummary
} from "../types";

type FormControlChangeEvent = ChangeEvent<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
>;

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
    const [showDropdown, setShowDropdown] = useState(false);
    const [showNewRecipientModal, setShowNewRecipientModal] = useState(false);
    const [showNewGroupModal, setShowNewGroupModal] = useState(false);
    const [allUsers, setAllUsers] = useState<UserSummary[]>([]);
    
    const dropdownRef = useRef<HTMLDivElement>(null);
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
    };

    useSocket(userInfo, handleChatMessage, handleGroupMessage);

    // Fetch users for group chat selection
    useEffect(() => {
        fetch("/api/users")
            .then((response) => response.json())
            .then((data: unknown) => {
                if (Array.isArray(data)) {
                    setAllUsers(data);
                } else {
                    setAllUsers([]);
                }
            })
            .catch((error) => {
                console.error("Error fetching users:", error);
                setAllUsers([]);
            });
    }, []);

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
                setRecipients([...newRecipients] as string[]);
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

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    // Event handlers
    const handleChange = (e: FormControlChangeEvent) => setMessage(e.target.value);

    const handleNewChatGroupChange = (e: FormControlChangeEvent) => {
        const value = e.target.value;
        if (value === "new-recipient") {
            setShowNewRecipientModal(true);
        } else if (value === "new-group") {
            setShowNewGroupModal(true);
        }
    };

    const handleSelectedRecipientChange = (e: FormControlChangeEvent) => {
        const value = e.target.value;
        if (value === "") {
            setSelectedRecipient("");
            setChatType("");
            setRecipientInfo(null);
        } else {
            setSelectedRecipient(value);
            setChatType("direct");
        }
    };

    const handleSelectedGroupChange = (e: FormControlChangeEvent) => {
        const value = e.target.value;
        if (value === "") {
            setSelectedRecipient("");
            setChatType("");
            setRecipientInfo(null);
        } else {
            setSelectedRecipient(value);
            setChatType("group");
        }
    };

    const handleClearSelection = () => {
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
        setShowDropdown(false);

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

    const handleCogClick = () => setShowDropdown((prevState) => !prevState);

    // Click outside handler
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setShowDropdown(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    return (
        <Container fluid className="content-container">
            {error && <div className="error-message">{error}</div>}
            
            <ChatHeader recipientInfo={recipientInfo} chatType={chatType} />
            
            <MessageList 
                displayedMessages={displayedMessages}
                userInfo={currentUser}
                messagesEndRef={messagesEndRef}
            />
            
            <div id="form-container" className="form-container">
                <Form
                    id="form"
                    onSubmit={handleSubmit}
                    className="form d-flex align-items-center">
                    
                    <ChatControls
                        chatType={chatType}
                        selectedRecipient={selectedRecipient}
                        recipients={recipients}
                        groups={groups}
                        showDropdown={showDropdown}
                        dropdownRef={dropdownRef}
                        onClearSelection={handleClearSelection}
                        onNewChatGroupChange={handleNewChatGroupChange}
                        onSelectedRecipientChange={handleSelectedRecipientChange}
                        onSelectedGroupChange={handleSelectedGroupChange}
                        onCogClick={handleCogClick}
                        onClearChat={handleClearChat}
                        onDeleteChat={handleDeleteChat}
                    />

                    <InputGroup className="flex-grow-1">
                        <Form.Control
                            type="text"
                            autoComplete="off"
                            value={message}
                            onChange={handleChange}
                            className="msg-submit"
                        />
                        <Button type="submit" variant="dark" disabled={sending}>
                            Send
                        </Button>
                    </InputGroup>
                </Form>
            </div>

            <NewChatModal
                show={showNewRecipientModal}
                onHide={() => setShowNewRecipientModal(false)}
                onSubmit={handleNewRecipientSubmit}
                allUsers={allUsers}
                userInfo={userInfo}
            />

            <NewGroupModal
                show={showNewGroupModal}
                onHide={() => setShowNewGroupModal(false)}
                onSubmit={handleNewGroupSubmit}
                allUsers={allUsers}
                userInfo={userInfo}
            />
        </Container>
    );
};

export default ChatPage;
