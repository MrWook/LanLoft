// The backend stores the path of the logo like the one of an order image, so the public url goes in front.
export default (logoUrl: string): string => {
  return useRuntimeConfig().public.publicUrl + logoUrl
}
