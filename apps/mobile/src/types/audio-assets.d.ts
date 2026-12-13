/** Arquivos de áudio empacotados no app: o Metro devolve um identificador numérico do recurso. */
declare module '*.wav' {
  const source: number;
  export default source;
}
