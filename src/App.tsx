import { lazy, Suspense, type ReactNode } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Outlet } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { TrackingScripts } from "@/components/tracking/TrackingScripts";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import { Loader2 } from "lucide-react";
import Index from "./pages/Index";

// Rotas fora da home são carregadas sob demanda: o painel (e o recharts)
// não precisam baixar junto com a página inicial.
const Works = lazy(() => import("./pages/Works"));
const Processo = lazy(() => import("./pages/Processo"));
const Sobre = lazy(() => import("./pages/Sobre"));
const Contato = lazy(() => import("./pages/Contato"));
const NichoPage = lazy(() => import("./pages/NichoPage"));
const Termos = lazy(() => import("./pages/Termos"));
const Privacidade = lazy(() => import("./pages/Privacidade"));
const NotFound = lazy(() => import("./pages/NotFound"));
const BudgetPublic = lazy(() => import("./pages/BudgetPublic"));
const ContractPublic = lazy(() => import("./pages/ContractPublic"));

const AdminLogin = lazy(() => import("./pages/admin/Login"));
const AdminDashboard = lazy(() => import("./pages/admin/Dashboard"));
const LeadsList = lazy(() => import("./pages/admin/LeadsList"));
const LeadDetail = lazy(() => import("./pages/admin/LeadDetail"));
const Portfolio = lazy(() => import("./pages/admin/Portfolio"));
const PortfolioForm = lazy(() => import("./pages/admin/PortfolioForm"));
const NichesList = lazy(() => import("./pages/admin/NichesList"));
const NichesForm = lazy(() => import("./pages/admin/NichesForm"));
const ClientsList = lazy(() => import("./pages/admin/ClientsList"));
const ClientDetail = lazy(() => import("./pages/admin/ClientDetail"));
const ClientsForm = lazy(() => import("./pages/admin/ClientsForm"));
const PartnersList = lazy(() => import("./pages/admin/PartnersList"));
const PartnersForm = lazy(() => import("./pages/admin/PartnersForm"));
const Analytics = lazy(() => import("./pages/admin/Analytics"));
const Tracking = lazy(() => import("./pages/admin/Tracking"));
const Config = lazy(() => import("./pages/admin/Config"));
const BudgetTemplatesList = lazy(() => import("./pages/admin/BudgetTemplatesList"));
const BudgetTemplateForm = lazy(() => import("./pages/admin/BudgetTemplateForm"));
const ContractsList = lazy(() => import("./pages/admin/ContractsList"));

const GalleryIndex = lazy(() => import("./pages/GalleryIndex"));
const ClientGallery = lazy(() => import("./pages/ClientGallery"));
const GalleriesList = lazy(() => import("./pages/admin/gallery/GalleriesList"));
const GalleryEditor = lazy(() => import("./pages/admin/gallery/GalleryEditor"));
const GalleryStorage = lazy(() => import("./pages/admin/gallery/StoragePage"));
const GallerySettings = lazy(() => import("./pages/admin/gallery/SettingsPage"));

const queryClient = new QueryClient();

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Loader2 className="w-8 h-8 animate-spin text-gold" aria-label="Carregando" />
    </div>
  );
}

/** Agrupa rotas protegidas sem repetir <ProtectedRoute> em cada uma. */
function ProtectedGroup({ requiredRole }: { requiredRole?: "admin" | "editor" }) {
  return (
    <ProtectedRoute requiredRole={requiredRole}>
      <Outlet />
    </ProtectedRoute>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
          <TrackingScripts />
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<Index />} />
              <Route path="/works" element={<Works />} />
              <Route path="/processo" element={<Processo />} />
              <Route path="/sobre" element={<Sobre />} />
              <Route path="/contato" element={<Contato />} />
              <Route path="/nicho/:nicho" element={<NichoPage />} />
              <Route path="/termos" element={<Termos />} />
              <Route path="/privacidade" element={<Privacidade />} />

              {/* Galeria do cliente (link exclusivo, sem login) */}
              <Route path="/galeria" element={<GalleryIndex />} />
              <Route path="/galeria/:slug" element={<ClientGallery />} />

              {/* Public token routes */}
              <Route path="/orcamento/:token" element={<BudgetPublic />} />
              <Route path="/contrato/:token" element={<ContractPublic />} />

              {/* Admin Routes */}
              <Route path="/admin/login" element={<AdminLogin />} />
              <Route element={<ProtectedGroup />}>
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/admin/leads" element={<LeadsList />} />
                <Route path="/admin/leads/:id" element={<LeadDetail />} />
                <Route path="/admin/portfolio" element={<Portfolio />} />
                <Route path="/admin/portfolio/new" element={<PortfolioForm />} />
                <Route path="/admin/portfolio/:id/edit" element={<PortfolioForm />} />
                <Route path="/admin/nichos" element={<NichesList />} />
                <Route path="/admin/nichos/new" element={<NichesForm />} />
                <Route path="/admin/nichos/:id/edit" element={<NichesForm />} />
                <Route path="/admin/clients" element={<ClientsList />} />
                <Route path="/admin/clients/new" element={<ClientsForm />} />
                <Route path="/admin/clients/:id" element={<ClientDetail />} />
                <Route path="/admin/clients/:id/edit" element={<ClientsForm />} />
                {/* Aliases em português (rotas solicitadas) */}
                <Route path="/admin/clientes" element={<ClientsList />} />
                <Route path="/admin/clientes/new" element={<ClientsForm />} />
                <Route path="/admin/clientes/:id" element={<ClientDetail />} />
                <Route path="/admin/clientes/:id/edit" element={<ClientsForm />} />
                {/* Galerias fotográficas */}
                <Route path="/admin/albuns" element={<GalleriesList />} />
                <Route path="/admin/albuns/new" element={<GalleryEditor />} />
                <Route path="/admin/albuns/:id" element={<GalleryEditor />} />
                <Route path="/admin/armazenamento" element={<GalleryStorage />} />
                <Route path="/admin/partners" element={<PartnersList />} />
                <Route path="/admin/partners/new" element={<PartnersForm />} />
                <Route path="/admin/partners/:id/edit" element={<PartnersForm />} />
                <Route path="/admin/analytics" element={<Analytics />} />
                <Route path="/admin/orcamentos" element={<BudgetTemplatesList />} />
                <Route path="/admin/orcamentos/new" element={<BudgetTemplateForm />} />
                <Route path="/admin/orcamentos/:id/edit" element={<BudgetTemplateForm />} />
                <Route path="/admin/contratos" element={<ContractsList />} />
              </Route>
              <Route element={<ProtectedGroup requiredRole="admin" />}>
                <Route path="/admin/tracking" element={<Tracking />} />
                <Route path="/admin/config" element={<Config />} />
                <Route path="/admin/configuracoes" element={<GallerySettings />} />
              </Route>

              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
