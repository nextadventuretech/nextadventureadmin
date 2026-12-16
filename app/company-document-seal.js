import { readFile } from "node:fs/promises";
import { join } from "node:path";

const filename = "nexa-company-seal.png";
const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export async function companyDocumentSeal(client) {
  const configuredBucket = process.env.NEXA_COMPANY_SEAL_BUCKET;
  let bytes = configuredBucket ? null
    : await readFile(join(process.cwd(), ".nexa-private", filename)).catch(() => null);
  if (!bytes) {
    const bucket = configuredBucket || "nexa-document-assets";
    const { data, error } = await client.storage.from(bucket).download(filename);
    if (error || !data || data.size > 250_000) return null;
    bytes = Buffer.from(await data.arrayBuffer());
  }
  return bytes && bytes.length <= 250_000 && bytes.subarray(0, 8).equals(pngHeader) ? bytes : null;
}

export async function companyDocumentSealUri(client) {
  const bytes = await companyDocumentSeal(client);
  return bytes ? "data:image/png;base64," + bytes.toString("base64") : null;
}
