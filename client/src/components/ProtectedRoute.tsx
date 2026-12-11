import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAppSelector } from "../reduxStore";

// protects routes on frontend
const ProtectedRoute = ({ children }: { children: ReactNode }) => {
	const { userInfo } = useAppSelector((state) => state.auth);

	if (!userInfo) {
		return <Navigate to="/login" />;
	}
	return <>{children}</>;
};

export default ProtectedRoute;
