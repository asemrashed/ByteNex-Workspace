import type { StorageProvider } from "./types";
import { cloudinaryProvider } from "./cloudinary";

// Factory that resolves the storage provider from environment
// Defaults to Cloudinary; switch to "local" for local-disk development if needed
export function getStorageProvider(): StorageProvider {
  const provider = process.env.STORAGE_PROVIDER || "cloudinary";

  switch (provider) {
    case "cloudinary":
      return cloudinaryProvider;
    // case "local":
    //   return new LocalProvider();
    default:
      return cloudinaryProvider;
  }
}

