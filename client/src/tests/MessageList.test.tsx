import { createRef } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import MessageList from "../components/MessageList";
import type { ChatMessage, UserInfo } from "../types";

window.HTMLElement.prototype.scrollIntoView = jest.fn();

const alice: UserInfo = { _id: "a", email: "alice@demo.test", displayName: "alice" };
const now = new Date().toISOString();

function renderMessages(messages: ChatMessage[], showSenders = false, handlers: Partial<React.ComponentProps<typeof MessageList>> = {}) {
	return render(
		<MessageList
			displayedMessages={messages}
			userInfo={alice}
			messagesEndRef={createRef<HTMLDivElement>()}
			showSenders={showSenders}
			{...handlers}
		/>
	);
}

describe("MessageList", () => {
	test("message text containing HTML is shown as text, never rendered as markup (XSS)", () => {
		const payloads = [
			'<img src="x" onerror="window.__xss = true">',
			"<script>window.__xss = true</script>",
			'<a href="javascript:alert(1)">click</a>'
		];
		const { container } = renderMessages(
			payloads.map((text, i) => ({ _id: `m${i}`, sender: "mallory", recipient: "alice", text, timestamp: now }))
		);

		expect(container.querySelector("img")).toBeNull();
		expect(container.querySelector("script")).toBeNull();
		expect(container.querySelector("a")).toBeNull();
		for (const text of payloads) {
			expect(screen.getByText(text, { exact: false })).toBeInTheDocument();
		}
		expect((window as unknown as { __xss?: boolean }).__xss).toBeUndefined();
	});

	test("a sender name containing HTML is also escaped", () => {
		const { container } = renderMessages(
			[{ _id: "m1", sender: "<b>bold</b>", recipientGroup: "g1", text: "hi", timestamp: now }],
			true
		);
		expect(container.querySelector("b")).toBeNull();
		expect(screen.getByText("<b>bold</b>")).toBeInTheDocument();
	});

	test("own messages and others' messages are styled differently", () => {
		const { container } = renderMessages([
			{ _id: "m1", sender: "alice", recipient: "bob", text: "mine", timestamp: now },
			{ _id: "m2", sender: "bob", recipient: "alice", text: "theirs", timestamp: now }
		]);
		expect(container.querySelectorAll(".message--own")).toHaveLength(1);
		expect(container.querySelectorAll(".message--other")).toHaveLength(1);
	});

	test("sender names are shown in group chats, once per run of messages, but not for your own", () => {
		renderMessages(
			[
				{ _id: "m1", sender: "bob", recipientGroup: "g1", text: "one", timestamp: now },
				{ _id: "m2", sender: "bob", recipientGroup: "g1", text: "two", timestamp: now },
				{ _id: "m3", sender: "alice", recipientGroup: "g1", text: "three", timestamp: now }
			],
			true
		);
		expect(screen.getAllByText("bob")).toHaveLength(1);
		expect(screen.queryByText("alice")).not.toBeInTheDocument();
	});

	test("messages are grouped under a day divider", () => {
		renderMessages([{ _id: "m1", sender: "bob", recipient: "alice", text: "hi", timestamp: now }]);
		expect(screen.getByRole("separator")).toHaveTextContent("Today");
	});

	test("shows reactions grouped by emoji and highlights the ones you made", () => {
		renderMessages(
			[
				{
					_id: "m1",
					sender: "bob",
					recipient: "alice",
					text: "gg",
					timestamp: now,
					reactions: [
						{ emoji: "\u{1F525}", user: "a" },
						{ emoji: "\u{1F525}", user: "b" },
						{ emoji: "\u{1F44D}", user: "b" }
					]
				}
			],
			false,
			{ onReact: jest.fn() }
		);

		const fire = screen.getByRole("button", { name: "\u{1F525} 2, you reacted" });
		expect(fire).toHaveAttribute("aria-pressed", "true");
		expect(screen.getByRole("button", { name: "\u{1F44D} 1" })).toHaveAttribute("aria-pressed", "false");
	});

	test("clicking a reaction, or picking one from the menu, calls onReact", () => {
		const onReact = jest.fn();
		const msg: ChatMessage = { _id: "m1", sender: "bob", recipient: "alice", text: "gg", timestamp: now, reactions: [{ emoji: "\u{1F44D}", user: "b" }] };
		renderMessages([msg], false, { onReact });

		fireEvent.click(screen.getByRole("button", { name: "\u{1F44D} 1" }));
		expect(onReact).toHaveBeenCalledWith(msg, "\u{1F44D}");

		fireEvent.click(screen.getByRole("button", { name: "Add reaction" }));
		const menu = screen.getByRole("menu", { name: "Reactions" });
		fireEvent.click(within(menu).getByRole("menuitem", { name: "React with \u{1F3AE}" }));
		expect(onReact).toHaveBeenLastCalledWith(msg, "\u{1F3AE}");
		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
	});

	test("shows the quoted message on a reply and lets you reply to one", () => {
		const onReply = jest.fn();
		const reply: ChatMessage = {
			_id: "m2",
			sender: "bob",
			recipient: "alice",
			text: "yep, after 8",
			timestamp: now,
			replyTo: "m1",
			replyPreview: { sender: "alice", text: "you on tonight?" }
		};
		renderMessages([reply], false, { onReply });

		const quote = screen.getByText("you on tonight?").closest("blockquote")!;
		expect(quote).toHaveTextContent("alice");
		fireEvent.click(screen.getByRole("button", { name: "Reply" }));
		expect(onReply).toHaveBeenCalledWith(reply);
	});

	test("without handlers there are no action buttons", () => {
		renderMessages([{ _id: "m1", sender: "bob", recipient: "alice", text: "hi", timestamp: now }]);
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});
});
