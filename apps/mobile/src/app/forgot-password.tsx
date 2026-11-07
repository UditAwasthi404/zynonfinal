import { AuthStage } from "@/components/auth/auth-stage";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export default function ForgotPasswordScreen() {
  return (
    <AuthStage
      brandEyebrow="Account recovery"
      brandTitleTop="Reset your"
      brandTitleBottom="Password"
      brandLede="We'll email you a link to choose a new password."
      brandFooter="Zynon"
      eyebrow="Forgot password"
      titleTop="Email a"
      titleBottom="Reset link"
      lede="Enter the email on your account and we'll send a reset link."
      metaTop="Secure"
      metaBottom="recovery"
    >
      <ForgotPasswordForm />
    </AuthStage>
  );
}
