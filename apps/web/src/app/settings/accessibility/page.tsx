import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="Accessibility"
      description="Customize how Zynon looks and works to better suit your needs."
      points={[
        "Captions and alternative text preferences.",
        "Motion and contrast options as the product expands.",
      ]}
    />
  );
}
