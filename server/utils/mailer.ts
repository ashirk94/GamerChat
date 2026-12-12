import nodemailer, { type Transporter } from "nodemailer";

export interface MailMessage {
	to: string;
	subject: string;
	text: string;
	html?: string;
}

// When SMTP isn't configured (local development, the demo, tests), emails are
// printed to the server console instead and kept here, so they can be inspected.
const MAX_OUTBOX = 50;
export const outbox: MailMessage[] = [];

let transporter: Transporter | null = null;

function smtpTransport(): Transporter | null {
	if (!process.env.SMTP_HOST) return null;
	transporter ??= nodemailer.createTransport({
		host: process.env.SMTP_HOST,
		port: Number(process.env.SMTP_PORT) || 587,
		secure: process.env.SMTP_SECURE === "true",
		auth: process.env.SMTP_USER
			? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
			: undefined
	});
	return transporter;
}

export async function sendMail(message: MailMessage): Promise<void> {
	const transport = smtpTransport();
	if (transport) {
		await transport.sendMail({
			from: process.env.MAIL_FROM ?? "GamerChat <no-reply@gamerchat.local>",
			...message
		});
		return;
	}

	outbox.push(message);
	if (outbox.length > MAX_OUTBOX) outbox.shift();
	console.log(
		`\n[email] SMTP is not configured, so this email was not sent:\n` +
			`To: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n`
	);
}

/** Base URL for links in emails. Never derived from the request's Host header. */
export function appUrl(): string {
	return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}
