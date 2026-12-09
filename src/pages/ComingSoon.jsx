import { Hammer } from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import EmptyState from '../components/EmptyState.jsx'

export default function ComingSoon({ title, phase, text }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState icon={Hammer} title={`Built in ${phase}`} text={text} />
    </>
  )
}
