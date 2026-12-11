import { Router } from "express";

const router = Router();

router.get("/health", (req, res) => {
	res.status(200).json({ status: "UP" });
});

router.post("/login", (req, res) => {
	res.status(401).send("Unauthorized");
});

router.post("/", (req, res) => {
	const { message } = req.body as { message?: string };
	if (typeof message !== "string" || message.includes("<script>")) {
		res.status(400).send("Bad Request");
		return;
	}
	res.status(200).send("Comment received");
});

export default router;
