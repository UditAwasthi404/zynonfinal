import { Redirect } from "expo-router";

/** Legacy route — tabs home replaced `/home`. */
export default function HomeRedirect() {
  return <Redirect href="/(tabs)" />;
}
