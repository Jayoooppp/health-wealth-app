package storage

import (
	"bytes"
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/google/uuid"
)

const signedURLTTL = 1 * time.Hour

// PhotoStorage abstracts private meal-photo storage (Supabase S3-compatible API).
type PhotoStorage interface {
	UploadPhoto(ctx context.Context, userID string, data []byte, contentType string) (string, error)
	DeletePhoto(ctx context.Context, objectKey string) error
	GetSignedURL(ctx context.Context, objectKey string) (string, error)
}

// S3PhotoStorage stores meal photos privately in Supabase Storage via S3 API.
type S3PhotoStorage struct {
	client    *s3.Client
	presigner *s3.PresignClient
	bucket    string
}

// NewS3PhotoStorage initializes an S3 client targeting Supabase Storage's
// S3-compatible endpoint using path-style addressing.
func NewS3PhotoStorage(
	ctx context.Context,
	endpoint, region, accessKeyID, secretAccessKey, bucket string,
) (*S3PhotoStorage, error) {
	if endpoint == "" || accessKeyID == "" || secretAccessKey == "" || bucket == "" {
		return nil, fmt.Errorf("Supabase S3 storage credentials are incomplete")
	}

	cfg, err := awsconfig.LoadDefaultConfig(
		ctx,
		awsconfig.WithRegion(region),
		awsconfig.WithCredentialsProvider(
			credentials.NewStaticCredentialsProvider(accessKeyID, secretAccessKey, ""),
		),
	)
	if err != nil {
		return nil, fmt.Errorf("load aws config: %w", err)
	}

	client := s3.NewFromConfig(cfg, func(o *s3.Options) {
		o.BaseEndpoint = aws.String(strings.TrimRight(endpoint, "/"))
		o.UsePathStyle = true
	})

	return &S3PhotoStorage{
		client:    client,
		presigner: s3.NewPresignClient(client),
		bucket:    bucket,
	}, nil
}

// UploadPhoto uploads a compressed meal image to {user_id}/{uuid}.jpg and returns the object key.
func (s *S3PhotoStorage) UploadPhoto(ctx context.Context, userID string, data []byte, contentType string) (string, error) {
	if len(data) == 0 {
		return "", fmt.Errorf("photo data is empty")
	}
	if strings.TrimSpace(contentType) == "" {
		contentType = "image/jpeg"
	}

	objectKey := fmt.Sprintf("%s/%s.jpg", userID, uuid.NewString())

	_, err := s.client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:      aws.String(s.bucket),
		Key:         aws.String(objectKey),
		Body:        bytes.NewReader(data),
		ContentType: aws.String(contentType),
	})
	if err != nil {
		return "", fmt.Errorf("upload meal photo: %w", err)
	}

	return objectKey, nil
}

// DeletePhoto removes an object from the private bucket.
func (s *S3PhotoStorage) DeletePhoto(ctx context.Context, objectKey string) error {
	if strings.TrimSpace(objectKey) == "" {
		return nil
	}
	_, err := s.client.DeleteObject(ctx, &s3.DeleteObjectInput{
		Bucket: aws.String(s.bucket),
		Key:    aws.String(objectKey),
	})
	if err != nil {
		return fmt.Errorf("delete meal photo: %w", err)
	}
	return nil
}

// GetSignedURL generates a 1-hour presigned GET URL for a private meal photo.
func (s *S3PhotoStorage) GetSignedURL(ctx context.Context, objectKey string) (string, error) {
	if strings.TrimSpace(objectKey) == "" {
		return "", nil
	}
	req, err := s.presigner.PresignGetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(s.bucket),
		Key:    aws.String(objectKey),
	}, s3.WithPresignExpires(signedURLTTL))
	if err != nil {
		return "", fmt.Errorf("presign meal photo: %w", err)
	}
	return req.URL, nil
}
