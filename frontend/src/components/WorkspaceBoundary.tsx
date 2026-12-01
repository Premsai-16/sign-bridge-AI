import { Component, type ReactNode } from 'react'
export default class WorkspaceBoundary extends Component<{children:ReactNode},{failed:boolean; updated:boolean}> {
 state={failed:false,updated:false}
 static getDerivedStateFromError(error: unknown){return {failed:true,updated:error instanceof Error && /dynamically imported|module script|Loading chunk/i.test(error.message)}}
 render(){
  if(this.state.failed)return <main className="page-width py-20"><h1 className="text-3xl font-bold">{this.state.updated ? 'The website was updated' : 'This screen couldn’t open'}</h1><p className="my-4">{this.state.updated ? 'Reload to open the current version.' : 'Reload to try again.'} Preferences already saved to your account are safe. Unsaved changes may be lost.</p><button className="action-primary" onClick={()=>window.location.reload()}>Reload SignBridge</button><a className="action-secondary ml-3" href="/">Return home</a></main>
  return this.props.children
 }
}
