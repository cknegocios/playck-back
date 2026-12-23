// No Worker os arquivos são do Supabase (`SupabaseStorageProvider`), que não usa o
// SDK da AWS. Isto só o tira do pacote; se for chamado, é configuração errada.
class SemArquivos {
  send() {
    return Promise.reject(
      new Error('O Worker não usa o Spaces: confira STORAGE_PROVEDOR.'),
    );
  }
}
module.exports = {
  S3Client: SemArquivos,
  PutObjectCommand: class {},
  GetObjectCommand: class {},
  HeadObjectCommand: class {},
  DeleteObjectCommand: class {},
  ListObjectsV2Command: class {},
  getSignedUrl: () =>
    Promise.reject(
      new Error('O Worker não usa o Spaces: confira STORAGE_PROVEDOR.'),
    ),
};
