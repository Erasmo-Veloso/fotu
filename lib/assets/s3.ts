import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { ObjectInspector, UploadSigner } from "./handlers";
import { convertImagePreview } from "./image-preview";
import { displayObjectKey } from "../uploads/formats";
import { MAX_PHOTO_BYTES } from "../uploads/limits";

const client = new S3Client({
  region: process.env.S3_REGION ?? "us-east-1",
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  // Presigned browser PUTs have no body when the signature is generated.
  // Avoid signing the SDK's default CRC32 for that empty body.
  requestChecksumCalculation: "WHEN_REQUIRED",
  credentials: process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } : undefined,
});
function bucket() { if (!process.env.S3_BUCKET) throw new Error("S3_BUCKET is required"); return process.env.S3_BUCKET; }
export async function createTemporaryDownloadUrl(key: string) {
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket(), Key: key }), { expiresIn: 60 });
}
export const s3UploadSigner: UploadSigner = {
  async signPut({ key, contentType }) {
    const url = await getSignedUrl(client, new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType }), { expiresIn: 300 });
    return { url };
  },
};
export const s3ObjectInspector: ObjectInspector = {
  async preparePreview(sourceKey, objectKey, etag, contentType) {
    const result = await client.send(new GetObjectCommand({
      Bucket: bucket(), Key: sourceKey, ...(etag ? { IfMatch: etag } : {}),
    }));
    if (!result.Body || !result.ContentLength || result.ContentLength > MAX_PHOTO_BYTES) throw new Error("Imagem indisponível.");
    const input = await result.Body.transformToByteArray();
    const preview = await convertImagePreview(input, contentType);
    await client.send(new PutObjectCommand({
      Bucket: bucket(), Key: displayObjectKey(objectKey, contentType), Body: preview, ContentType: "image/jpeg",
    }));
  },
  async inspect(key) {
    let head;
    try { head = await client.send(new HeadObjectCommand({ Bucket: bucket(), Key: key })); }
    catch (error) { if (error instanceof Error && (error.name === "NotFound" || error.name === "NoSuchKey")) return null; throw error; }
    const size = head.ContentLength;
    if (size === undefined) return null;
    const result = await client.send(new GetObjectCommand({ Bucket: bucket(), Key: key, Range: "bytes=0-15" }));
    const prefix = result.Body ? await result.Body.transformToByteArray() : new Uint8Array();
    return { sizeBytes: size, prefix, etag: head.ETag };
  },
  async finalize(stagingKey, objectKey, etag) {
    const copySource = `/${bucket()}/${stagingKey.split("/").map(encodeURIComponent).join("/")}`;
    await client.send(new CopyObjectCommand({ Bucket: bucket(), Key: objectKey, CopySource: copySource, CopySourceIfMatch: etag }));
    await client.send(new DeleteObjectCommand({ Bucket: bucket(), Key: stagingKey }));
  },
  async delete(key) { await client.send(new DeleteObjectCommand({ Bucket: bucket(), Key: key })); },
};
