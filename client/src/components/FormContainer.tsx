import type { ReactNode } from "react";

interface FormContainerProps {
	title: string;
	subtitle?: string;
	footer?: ReactNode;
	children: ReactNode;
}

// Centered card used by the login and sign-up pages
function FormContainer({ title, subtitle, footer, children }: FormContainerProps) {
	return (
		<div className="auth-page">
			<div className="auth-card">
				<img src="/images/logo-mark.svg" alt="" className="auth-logo" />
				<h1 className="auth-title">{title}</h1>
				{subtitle && <p className="auth-subtitle">{subtitle}</p>}
				{children}
				{footer && <div className="auth-footer">{footer}</div>}
			</div>
		</div>
	);
}

export default FormContainer;
