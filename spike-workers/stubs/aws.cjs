// O provedor de arquivos será outro (Supabase Storage); aqui só não pesa.
class Nada { send() { throw new Error('storage fora do spike'); } }
module.exports = { S3Client: Nada, PutObjectCommand: Nada, GetObjectCommand: Nada, HeadObjectCommand: Nada, DeleteObjectCommand: Nada, ListObjectsV2Command: Nada, getSignedUrl: () => { throw new Error('storage fora do spike'); } };
