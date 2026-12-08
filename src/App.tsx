import { BrowserRouter, Route, Routes } from "react-router-dom";
import { FormsProvider } from "./components/Forms";
import { Layout } from "./components/Layout";
import { StoreProvider } from "./data/store";
import { ApprovalsPage } from "./pages/Approvals";
import { ClientPage, ClientsPage } from "./pages/Clients";
import { InvoicesPage } from "./pages/Invoices";
import { JobPage, JobsPage } from "./pages/Jobs";
import { MyJobsPage } from "./pages/MyJobs";
import { NotFound } from "./pages/NotFound";
import { SchedulePage } from "./pages/Schedule";
import { TodayPage } from "./pages/Today";

export function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <FormsProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<TodayPage />} />
              <Route path="schedule" element={<SchedulePage />} />
              <Route path="jobs" element={<JobsPage />} />
              <Route path="jobs/:id" element={<JobPage />} />
              <Route path="clients" element={<ClientsPage />} />
              <Route path="clients/:id" element={<ClientPage />} />
              <Route path="invoices" element={<InvoicesPage />} />
              <Route path="approvals" element={<ApprovalsPage />} />
              <Route path="my-jobs" element={<MyJobsPage />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </FormsProvider>
      </BrowserRouter>
    </StoreProvider>
  );
}
