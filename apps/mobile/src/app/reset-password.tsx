import { useLocalSearchParams } from "expo-router";
import { AuthStage } from "@/components/auth/auth-stage";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const token = Array.isArray(params.token) ? params.token[0] ?? "" : params.token ?? "";

  return (
    <AuthStage
      brandEyebrow="Account recovery"
      brandTitleTop="Choose a"
      brandTitleBottom="New password"
      brandLede="Pick a new password to get back into your account."
      brandFooter="Zynon"
      eyebrow="Reset password"
      titleTop="Set a new"
      titleBottom="Password"
      lede="Pick a new password at least 8 characters long."
      metaTop="Secure"
      metaBottom="recovery"
    >
      <ResetPasswordForm token={token} />
    </AuthStage>
  );
}
