import { Layout } from "@/components/layout/Layout";
import { HeroSection } from "@/components/home/HeroSection";
import { NichosSection } from "@/components/home/NichosSection";
import { ProcessoPreview } from "@/components/home/ProcessoPreview";
import { CTASection } from "@/components/home/CTASection";
import { ClientsSection } from "@/components/home/ClientsSection";
import { LocationSection } from "@/components/home/LocationSection";
import { usePageMeta } from "@/hooks/usePageMeta";

const Index = () => {
  usePageMeta({
    title: "Blackboy Films | Produção Audiovisual Premium",
    description:
      "Transformamos histórias em experiências cinematográficas inesquecíveis. Produção audiovisual premium para casamentos, eventos, clínicas, marcas e mais.",
    path: "/",
  });

  return (
    <Layout>
      <HeroSection />
      <NichosSection />
      <ProcessoPreview />
      <CTASection />
      <ClientsSection />
      <LocationSection />
    </Layout>
  );
};

export default Index;
