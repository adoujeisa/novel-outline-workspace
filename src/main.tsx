import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xyflow/react/dist/style.css'
import './styles.css'
import './base-appearance.css'
import App from './App'
import { WorkShelf } from './components/WorkShelf'
import { activeWorkId } from './local-workspace'
import './workbench.css'

document.documentElement.dataset.theme = localStorage.getItem('novel-outline/theme') === 'dark' ? 'dark' : 'light'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {activeWorkId ? <App /> : <WorkShelf />}
  </StrictMode>,
)
