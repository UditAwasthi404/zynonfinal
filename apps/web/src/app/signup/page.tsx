import { AuthStage } from "@/components/auth/auth-stage";
import { SignupForm } from "@/components/auth/signup-form";

export default function SignupPage() {
  return (
    <AuthStage
      brandLede="One place for the people you actually keep up with."
      eyebrow="Get started"
      titleTop="Create your"
      titleBottom="Account"
      lede="Posts, profiles, and live chat in one account."
      metaTop="Posts, profiles,"
      metaBottom="and live chat."
    >
      <SignupForm editorial />
    </AuthStage>
  );
}
