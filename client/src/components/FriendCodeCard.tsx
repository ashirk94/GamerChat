import { useState } from "react";
import { Button } from "react-bootstrap";
import { FaCheck, FaCopy, FaSyncAlt } from "react-icons/fa";
import { toast } from "react-toastify";
import { useGetUserProfileQuery, useResetFriendCodeMutation } from "../slices/usersApiSlice";
import { getErrorMessage } from "../utils/errorMessage";

/** Your friend code and username: copy them to share, or reset the code if it spreads too far. */
function FriendCodeCard() {
	const { data: profile } = useGetUserProfileQuery();
	const [resetCode, { isLoading }] = useResetFriendCodeMutation();
	const [copied, setCopied] = useState<"code" | "username" | null>(null);

	if (!profile?.friendCode) return null;

	const copy = async (kind: "code" | "username", text: string) => {
		try {
			await navigator.clipboard.writeText(text);
			setCopied(kind);
			setTimeout(() => setCopied(null), 1500);
		} catch {
			toast.error("Couldn't copy. Select the text and copy it instead.");
		}
	};

	const reset = async () => {
		try {
			await resetCode().unwrap();
			toast.success("Your friend code was reset");
		} catch (err) {
			toast.error(getErrorMessage(err) ?? "Couldn't reset your code. Please try again.");
		}
	};

	return (
		<section className="panel friend-code-card" aria-labelledby="friend-code-heading">
			<h2 id="friend-code-heading" className="panel-title">
				Your friend code
			</h2>
			<div className="friend-code-row">
				<code className="friend-code">
					{profile.friendCode}
				</code>
				<Button variant="ghost" size="sm" onClick={() => copy("code", profile.friendCode!)}>
					{copied === "code" ? <FaCheck className="me-2" /> : <FaCopy className="me-2" />}
					{copied === "code" ? "Copied" : "Copy code"}
				</Button>
				<Button variant="link" size="sm" className="text-muted-soft" disabled={isLoading} onClick={reset}>
					<FaSyncAlt className="me-2" size={11} />
					Reset
				</Button>
			</div>
			{profile.username && (
				<p className="friend-code-hint">
					Or share your username,{" "}
					<button type="button" className="inline-copy" onClick={() => copy("username", profile.username!)}>
						@{profile.username}
						{copied === "username" && " (copied)"}
					</button>
					. Anyone with your code can send you a request, and you choose whether to accept.
				</p>
			)}
		</section>
	);
}

export default FriendCodeCard;
