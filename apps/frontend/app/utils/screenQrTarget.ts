// What the QR code of the big screen leads to: the address of LanLoft as the screen itself opened it, or, while sign-up is
// open, the sign-up of it. The label is the address without the query, as people read it below the code.
export default function screenQrTarget(
  origin: string,
  isSignUpOpen: boolean,
): { url: string; label: string; isSignUp: boolean } {
  return {
    url: isSignUpOpen ? `${origin}/?signUp=1` : origin,
    label: origin,
    isSignUp: isSignUpOpen,
  }
}
