"use client";
import { useParams } from "next/navigation";
import { InvestigationView } from "@/components/investigations/investigation-view";
export default function IncidentDetail(){const {id}=useParams<{id:string}>();return <InvestigationView id={id} key={id}/>;}
