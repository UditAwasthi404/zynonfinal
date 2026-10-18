import { AuthStage } from "@/components/auth/auth-stage";
import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage() {
  return (
    <AuthStage
      brandLede="Enhance your connections and expand your network."
      eyebrow="Welcome back"
      titleTop="Sign in and"
      titleBottom="Collaborate"
      lede="Continue where your conversations left off."
      metaTop="Posts, people,"
      metaBottom="and messages."
    >
      <LoginForm editorial />
    </AuthStage>
  );
}
