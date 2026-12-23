// Os arquivos vão para o Supabase na fatia E; até lá, o Worker não os serve.
class SemArquivos {
  send() {
    return Promise.reject(new Error('Arquivos ainda não ligados no Worker.'));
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
    Promise.reject(new Error('Arquivos ainda não ligados no Worker.')),
};
