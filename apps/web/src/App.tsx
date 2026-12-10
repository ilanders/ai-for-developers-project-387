import { createTheme, MantineProvider } from '@mantine/core'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import HomePage from './pages/HomePage.tsx'
import OwnerPage from './pages/OwnerPage.tsx'
import ReservationPage from './pages/ReservationPage.tsx'

const theme = createTheme({
  primaryColor: 'indigo',
})

function App() {
  return (
    <MantineProvider theme={theme}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/booking" element={<ReservationPage />} />
          <Route path="/owner" element={<OwnerPage />} />
        </Routes>
      </BrowserRouter>
    </MantineProvider>
  )
}

export default App
