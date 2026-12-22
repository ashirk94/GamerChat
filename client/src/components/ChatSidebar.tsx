import { FaHashtag, FaPlus } from "react-icons/fa";
import Avatar from "./Avatar";
import type { ChatType, Group, UserInfo } from "../types";

interface ChatSidebarProps {
	currentUser: UserInfo;
	currentUserPicture: string | null;
	recipients: string[];
	groups: Group[];
	chatType: ChatType;
	selectedRecipient: string;
	onSelectDirect: (displayName: string) => void;
	onSelectGroup: (groupId: string) => void;
	onNewChat: () => void;
	onNewGroup: () => void;
	/** Display names of friends who are online. */
	onlineNames?: Set<string>;
}

// Conversation list: the signed-in user, then direct messages and groups
const ChatSidebar = ({
	currentUser,
	currentUserPicture,
	recipients,
	groups,
	chatType,
	selectedRecipient,
	onSelectDirect,
	onSelectGroup,
	onNewChat,
	onNewGroup,
	onlineNames
}: ChatSidebarProps) => {
	const directChats = recipients.filter((name) => name && name.trim() !== "");
	const groupChats = groups.filter(
		(group) => group && typeof group.name === "string" && group.name.trim() !== ""
	);

	return (
		<aside className="chat-sidebar" aria-label="Conversations">
			<div className="sidebar-me">
				<Avatar name={currentUser.displayName} src={currentUserPicture} size={38} />
				<div className="min-w-0">
					<div className="me-name text-truncate">{currentUser.displayName}</div>
					<div className="me-status">Online</div>
				</div>
			</div>

			<div className="sidebar-scroll">
				<section className="sidebar-section">
					<div className="sidebar-heading">
						<span>Direct messages</span>
						<button
							type="button"
							className="btn-icon"
							onClick={onNewChat}
							aria-label="New chat"
							title="New chat">
							<FaPlus size={12} />
						</button>
					</div>
					{directChats.length === 0 && (
						<div className="sidebar-empty">No conversations yet.</div>
					)}
					{directChats.map((name) => {
						const active = chatType === "direct" && selectedRecipient === name;
						return (
							<button
								key={name}
								type="button"
								className={`conversation ${active ? "active" : ""}`}
								aria-current={active ? "true" : undefined}
								onClick={() => onSelectDirect(name)}>
								<Avatar name={name} size={36} online={onlineNames?.has(name)} />
								<span className="conversation-name">{name}</span>
								{onlineNames?.has(name) && <span className="visually-hidden">(online)</span>}
							</button>
						);
					})}
				</section>

				<section className="sidebar-section">
					<div className="sidebar-heading">
						<span>Groups</span>
						<button
							type="button"
							className="btn-icon"
							onClick={onNewGroup}
							aria-label="New group"
							title="New group">
							<FaPlus size={12} />
						</button>
					</div>
					{groupChats.length === 0 && <div className="sidebar-empty">No groups yet.</div>}
					{groupChats.map((group) => {
						const active = chatType === "group" && selectedRecipient === group._id;
						return (
							<button
								key={group._id}
								type="button"
								className={`conversation ${active ? "active" : ""}`}
								aria-current={active ? "true" : undefined}
								onClick={() => onSelectGroup(group._id)}>
								<span className="group-mark">
									<FaHashtag />
								</span>
								<span className="conversation-name">{group.name}</span>
							</button>
						);
					})}
				</section>
			</div>
		</aside>
	);
};

export default ChatSidebar;
