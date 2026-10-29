// "use client";
// 
// import { useEffect } from "react";
// import { useParams, useRouter } from "next/navigation";
// 
// /** Legacy detail route — CRUD lives on /marketplace now. */
// export default function MarketplaceAppRedirect() {
//   const params = useParams<{ appId: string }>();
//   const router = useRouter();
//   useEffect(() => {
//     router.replace("/marketplace");
//   }, [params.appId, router]);
//   return <p className="p-6 text-sm text-text-muted">Redirecting to marketplace…</p>;
// }
