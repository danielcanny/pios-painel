'use client'

import { useParams } from 'next/navigation'
import FormMarca from '../../components/FormMarca'

export default function EditarMarca() {
  const { id } = useParams()
  return <FormMarca id={id} />
}
