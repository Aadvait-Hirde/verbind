import { CreateBucketCommand, HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";

const bucket = process.env.VERBIND_S3_BUCKET;
if (!bucket) throw new Error("Set VERBIND_S3_BUCKET.");
const storage = new S3Client({ region: process.env.VERBIND_S3_REGION ?? "us-east-1", endpoint: process.env.VERBIND_S3_ENDPOINT, forcePathStyle: true });
for (let attempt = 0; attempt < 20; attempt++) {
  try {
    try { await storage.send(new HeadBucketCommand({ Bucket: bucket })); }
    catch { await storage.send(new CreateBucketCommand({ Bucket: bucket })); }
    console.log("Verbind artifact bucket ready");
    break;
  } catch (error) {
    if (attempt === 19) throw error;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}
