import React from 'react'
import ReactDOM from 'react-dom/client'
import { initRuntime } from './services'
import App from './App'
import './index.css'

initRuntime()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
