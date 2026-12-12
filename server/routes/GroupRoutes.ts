import express from "express";
const router = express.Router();
import {
	createGroup,
	sendMessageToGroup,
	getGroupMessages,
	deleteGroupHistory,
	getGroups,
	getGroupById,
	renameGroup,
	addUserToGroup,
	removeMember,
	leaveGroup
} from "../controllers/GroupController.js";
import { protect } from "../middleware/authMiddleware.js";

router.route("/").post(protect, createGroup).get(protect, getGroups);
router.route("/:id").get(protect, getGroupById).patch(protect, renameGroup);
router.route("/:id/leave").post(protect, leaveGroup);
router.route("/:id/members/:userId").delete(protect, removeMember);
router.route("/:id/add-user").put(protect, addUserToGroup);
router.route("/:groupId/message").post(protect, sendMessageToGroup);
router.route("/:groupId/messages").get(protect, getGroupMessages);
router.route("/:groupId/delete").post(protect, deleteGroupHistory);

export default router;
