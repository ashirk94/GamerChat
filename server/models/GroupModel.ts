import mongoose, { Schema, type HydratedDocument, type Types } from "mongoose";

export interface IGroup {
	name: string;
	users: Types.ObjectId[];
	createdBy?: Types.ObjectId;
	messages: Types.ObjectId[];
}

export type GroupDocument = HydratedDocument<IGroup>;

const groupSchema = new Schema<IGroup>(
	{
		name: {
			type: String,
			required: true
		},
		users: [
			{
				type: Schema.Types.ObjectId,
				ref: "User"
			}
		],
		createdBy: {
			type: Schema.Types.ObjectId,
			ref: "User"
		},
		messages: [
			{
				type: Schema.Types.ObjectId,
				ref: "Message"
			}
		]
	},
	{
		timestamps: true
	}
);

const Group = mongoose.model<IGroup>("Group", groupSchema);

export default Group;
