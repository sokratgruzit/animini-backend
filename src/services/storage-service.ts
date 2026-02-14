import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const bucketName = 'animini-videos';

const supabase = createClient(supabaseUrl, supabaseServiceKey);

export class StorageService {
  /**
   * Generates a structured signed URL for direct file upload.
   * Path format: authors/{userId}/series/{seriesId}/{timestamp}.extension
   */
  public async createUploadUrl(
    userId: number,
    seriesId: string,
    fileName: string
  ) {
    const fileExtension = fileName.split('.').pop();
    const timestamp = Date.now();

    const filePath = `authors/${userId}/series/${seriesId}/${timestamp}.${fileExtension}`;

    const { data, error } = await supabase.storage
      .from(bucketName)
      .createSignedUploadUrl(filePath);

    if (error) {
      throw new Error(`Failed to create upload URL: ${error.message}`);
    }

    return {
      uploadUrl: data.signedUrl,
      fileKey: filePath,
    };
  }

  public async createAvatarUrl(userId: number, fileName: string) {
    const fileExtension = fileName.split('.').pop();
    const timestamp = Date.now();

    const filePath = `avatars/${userId}/${timestamp}.${fileExtension}`;

    const { data, error } = await supabase.storage
      .from(bucketName)
      .createSignedUploadUrl(filePath);

    if (error) {
      throw new Error(`Failed to create upload URL: ${error.message}`);
    }

    return {
      uploadUrl: data.signedUrl,
      fileKey: filePath,
    };
  }

  /**
   * ADMIN ACTION: Physical file deletion from Supabase Storage.
   */
  public async deleteFile(fileKey: string) {
    const { data, error } = await supabase.storage
      .from(bucketName)
      .remove([fileKey]);

    if (error) {
      throw new Error(`Failed to delete file from storage: ${error.message}`);
    }

    return data;
  }

  /**
   * FIX: Extracts the clean path from full URL if needed
   * and generates a temporary signed download link.
   */
  public async getDownloadUrl(input: string) {
    let fileKey = input;
    const searchStr = `${bucketName}/`;

    if (input.includes(searchStr)) {
      const index = input.indexOf(searchStr);
      fileKey = input.substring(index + searchStr.length);
    }

    console.log(`[StorageService] Final fileKey: "${fileKey}"`);

    const { data, error } = await supabase.storage
      .from(bucketName)
      .createSignedUrl(fileKey, 600);

    if (error) {
      throw new Error(`Supabase Error [Key: ${fileKey}]: ${error.message}`);
    }

    return data.signedUrl;
  }
}

export const storageService = new StorageService();
