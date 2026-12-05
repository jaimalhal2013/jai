declare module "pdf-lib-encrypt" {
  export function configure(pdfLib: object): void;
  export function lock(
    bytes: Uint8Array,
    password: string,
    options: { algo: "aes256" }
  ): Promise<Uint8Array>;
  export function unlockInPlace(document: object, password: string): Promise<void>;
}
