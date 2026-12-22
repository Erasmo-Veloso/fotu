import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { uploadPostConditions, type ObjectInspector, type UploadSigner } from "./handlers";

const client = new S3Client({
  region: process.env.S3_REGION ?? "us-east-1",
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  credentials: process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } : undefined,
});
function bucket() { if (!process.env.S3_BUCKET) throw new Error("S3_BUCKET is required"); return process.env.S3_BUCKET; }
export const s3UploadSigner: UploadSigner = {
  async signPost({ key, contentType }) {
    return createPresignedPost(client, { Bucket: bucket(), Key: key, Expires: 300, Fields: { "Content-Type": contentType }, Conditions: uploadPostConditions(contentType) });
  },
};
export const s3ObjectInspector: ObjectInspector = {
  async inspect(key) {
    const size = (await client.send(new HeadObjectCommand({ Bucket: bucket(), Key: key }))).ContentLength;
    if (size === undefined) return null;
    const result = await client.send(new GetObjectCommand({ Bucket: bucket(), Key: key, Range: "bytes=0-15" }));
    const prefix = result.Body ? await result.Body.transformToByteArray() : new Uint8Array();
    return { sizeBytes: size, prefix };
  },
  async delete(key) { await client.send(new DeleteObjectCommand({ Bucket: bucket(), Key: key })); },
};
