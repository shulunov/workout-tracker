import { createRoot } from 'react-dom/client'
import { App } from './App'
import { seedMissing } from './db'
import './styles.css'

const root = createRoot(document.getElementById('root')!)
seedMissing().then(
  () => root.render(<App />),
  (e) => {
    console.error(e)
    root.render(<div className="page"><h1>Не удалось открыть данные</h1>
      <p>Закройте приложение и откройте снова. Если не поможет, проверьте свободное место на телефоне. Не удаляйте иконку: вместе с ней удалятся тренировки.</p></div>)
  },
)
