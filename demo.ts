import { getDocs as list, onSnapshot, collection, setDoc } from 'firebase/firestore'
export async function lobby(db, players, ref) {
  onSnapshot(collection(db,'scores'), render)
  for (const id of players) await list(collection(db,'players',id,'items'))
  setInterval(()=>setDoc(ref, { online: true }), 5000)
}
