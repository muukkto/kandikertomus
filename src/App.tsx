import { useRoute } from "./lib/router";
import { UpdatePrompt } from "./components/UpdatePrompt";
import { AppProvider } from "./ui/AppContext";
import { Editor } from "./ui/editor/Editor";
import { Home } from "./ui/Home";
import { Preview } from "./ui/Preview";

export function App() {
  const route = useRoute();
  return (
    <AppProvider>
      {route.view === "kertomus" ? <Editor key={route.id} id={route.id} /> : route.view === "esikatselu" ? <Preview id={route.id} /> : <Home />}
      <UpdatePrompt />
    </AppProvider>
  );
}
