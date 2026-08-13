import type { ImagePickerAsset } from "expo-image-picker";
import { supabase } from "@/lib/supabase";

type SignatureResponse = {
  cloudName: string;
  apiKey: string;
  assetFolder: string;
  publicId: string;
  timestamp: number;
  signature: string;
};

export async function uploadAvatar(asset: ImagePickerAsset): Promise<string> {
  const { data, error } = await supabase.functions.invoke<SignatureResponse>("cloudinary-sign");
  if (error || !data) throw error ?? new Error("Không nhận được chữ ký tải ảnh");

  const form = new FormData();
  form.append("file", {
    uri: asset.uri,
    type: asset.mimeType || "image/jpeg",
    name: asset.fileName || `avatar-${Date.now()}.jpg`,
  } as any);
  form.append("api_key", data.apiKey);
  form.append("timestamp", String(data.timestamp));
  form.append("signature", data.signature);
  form.append("asset_folder", data.assetFolder);
  form.append("public_id", data.publicId);
  form.append("overwrite", "true");
  form.append("invalidate", "true");

  const response = await fetch(`https://api.cloudinary.com/v1_1/${data.cloudName}/image/upload`, { method: "POST", body: form });
  const result = await response.json();
  if (!response.ok || !result.secure_url) throw new Error(result.error?.message || "Cloudinary từ chối ảnh tải lên");
  return result.secure_url as string;
}
