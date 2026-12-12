import type { Types } from "mongoose";
import type { IUser } from "../models/UserModel.js";

/** Serializes a stored profile picture into a base64 payload for the client. */
export function serializeProfilePicture(picture: IUser["profilePicture"]) {
	return picture && picture.data
		? {
				data: picture.data.toString("base64"),
				contentType: picture.contentType
			}
		: null;
}

/** The only fields other users may see about someone. */
export function publicUser(user: Pick<IUser, "displayName" | "profilePicture"> & { _id: Types.ObjectId }) {
	return {
		_id: user._id.toString(),
		displayName: user.displayName,
		profilePicture: serializeProfilePicture(user.profilePicture)
	};
}

export type PublicUser = ReturnType<typeof publicUser>;
