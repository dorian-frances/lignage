import { render } from 'preact'
import '@fontsource-variable/bricolage-grotesque/standard.css'
import '@fontsource-variable/shantell-sans'
import { App } from './app.jsx'
import './styles.css'

render(<App />, document.getElementById('app'))
