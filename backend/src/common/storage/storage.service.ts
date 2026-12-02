import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { EnvService } from '../env/env.service';

@Injectable()
export class StorageService {
  private readonly client: S3Client;
  readonly uploadCacheControl = 'public, max-age=31536000, immutable';

  constructor(private readonly env: EnvService) {
    this.client = new S3Client({
      region: this.env.get('AWS_REGION') ?? 'us-east-1',
    });
  }

  async createUploadUrl(
    key: string,
    contentType: string,
    expiresIn = 300,
  ): Promise<string> {
    return this.withCredentialHandling(() =>
      getSignedUrl(
        this.client,
        new PutObjectCommand({
          Bucket: this.getBucket(),
          Key: key,
          ContentType: contentType,
          CacheControl: this.uploadCacheControl,
        }),
        { expiresIn },
      ),
    );
  }

  async createReadUrl(key: string, expiresIn = 3600): Promise<string> {
    return this.withCredentialHandling(() =>
      getSignedUrl(
        this.client,
        new GetObjectCommand({
          Bucket: this.getBucket(),
          Key: key,
        }),
        { expiresIn },
      ),
    );
  }

  async inspectImageObject(key: string): Promise<{
    contentType: string | undefined;
    contentLength: number | undefined;
    signature: Buffer;
  }> {
    const bucket = this.getBucket();
    const head = await this.withCredentialHandling(() =>
      this.client.send(new HeadObjectCommand({ Bucket: bucket, Key: key })),
    );
    const contentLength = head.ContentLength;
    if (!contentLength) {
      return { contentType: head.ContentType, contentLength, signature: Buffer.alloc(0) };
    }

    const result = await this.withCredentialHandling(() =>
      this.client.send(new GetObjectCommand({
        Bucket: bucket,
        Key: key,
        Range: 'bytes=0-11',
      })),
    );
    if (!result.Body) {
      throw new Error('S3 returned an empty image body');
    }

    return {
      contentType: head.ContentType,
      contentLength,
      signature: Buffer.from(await result.Body.transformToByteArray()),
    };
  }

  async deleteObject(key: string): Promise<void> {
    await this.withCredentialHandling(() =>
      this.client.send(new DeleteObjectCommand({
        Bucket: this.getBucket(),
        Key: key,
      })),
    );
  }

  private getBucket(): string {
    const bucket = this.env.get('S3_BUCKET')?.trim();
    if (!bucket) {
      throw new ServiceUnavailableException('Profile image storage is not configured');
    }
    return bucket;
  }

  private async withCredentialHandling<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      const errorName =
        typeof error === 'object' && error !== null && 'name' in error
          ? error.name
          : undefined;
      if (errorName === 'CredentialsProviderError') {
        throw new ServiceUnavailableException(
          'AWS credentials are unavailable. Configure an IAM role, AWS_PROFILE, or both AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY for the backend.',
        );
      }
      throw error;
    }
  }
}
