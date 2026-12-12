import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import MessageList from "../components/MessageList";
import type { ChatMessage, UserInfo } from "../types";

window.HTMLElement.prototype.scrollIntoView = jest.fn();

const alice: UserInfo = { _id: "a", email: "alice@demo.test", displayName: "alice" };
const now = new Date().toISOString();

function renderMessages(messages: ChatMessage[]) {
	return render(
		<MessageList
			displayedMessages={messages}
			userInfo={alice}
			messagesEndRef={createRef<HTMLDivElement>()}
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
		const { container } = renderMessages([
			{ _id: "m1", sender: "<b>bold</b>", recipient: "alice", text: "hi", timestamp: now }
		]);
		expect(container.querySelector("b")).toBeNull();
		expect(screen.getByText("<b>bold</b>")).toBeInTheDocument();
	});

	test("own messages and others' messages are styled differently", () => {
		const { container } = renderMessages([
			{ _id: "m1", sender: "alice", recipient: "bob", text: "mine", timestamp: now },
			{ _id: "m2", sender: "bob", recipient: "alice", text: "theirs", timestamp: now }
		]);
		expect(container.querySelectorAll(".message.user")).toHaveLength(1);
		expect(container.querySelectorAll(".message.recipient")).toHaveLength(1);
	});
});
