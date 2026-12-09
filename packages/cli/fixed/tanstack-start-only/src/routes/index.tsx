import { createFileRoute } from '@tanstack/react-router'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main className="mx-auto max-w-lg p-6 md:py-16">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>Workspace</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>Edit this page to start building your app.</CardContent>
      </Card>
    </main>
  )
}
