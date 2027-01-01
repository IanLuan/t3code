# T3 Code com artefatos do Claude

Fork pessoal e não oficial do [T3 Code](https://github.com/pingdotgg/t3code). A branch `main`
é sempre uma versão estável do T3 Code mais os commits deste fork.

## Atualizar para uma versão nova

```bash
fork/update.sh            # última versão estável
fork/update.sh --resume   # depois de resolver um conflito
git push --force-with-lease origin main
```

O script guarda o estado anterior em `backup/…`, refaz os commits sobre a versão nova, regenera as
traduções e roda `fork/check.sh`. Ele não envia nem instala nada. O push gera um APK e
um app de Mac novos nas releases do GitHub.

## Onde o fork mexe

Quase tudo fica em arquivos próprios, que não dão conflito:

- Servidor: `apps/server/src/provider/ClaudeArtifacts.ts`,
  `apps/server/src/orchestration-v2/threadArtifacts.ts`, `packages/contracts/src/artifacts.ts`
- Lógica dos apps: `packages/client-runtime/src/artifacts.ts` e `src/state/artifacts.ts`
- Web e desktop: `apps/web/src/components/artifacts/`, `ThreadArtifactsPanel.tsx`,
  `artifactSurface.ts` e `src/state/artifacts.ts`
- Android: `apps/mobile/src/features/artifacts/`, `more-tab.ts` e `WorkspaceMoreMenu.tsx`
- Uso e artefatos dentro da thread: `ThreadUsageSheet.tsx`, `ThreadArtifactsSheet.tsx`,
  `GaugeButton.tsx`, `useThreadLimits.ts` e o menu em `ThreadHeader.tsx`
- Identidade do app Android: `apps/mobile/fork.config.ts`
- Traduções: `fork/translations.pt-BR.json`. Não edite os textos do fork nos catálogos.

Nos arquivos do T3 Code só há ligações curtas. Para ver quais são:
`git diff --stat --diff-filter=M <versão>`.

O servidor lê os artefatos por uma interface interna do Claude Code. Se a lista parar de funcionar
depois de uma atualização do Claude Code, comece por `ClaudeArtifacts.ts`.

## T3 Connect

O build copia `.env.example` para `.env`, que é o que liga o T3 Connect em versões compiladas do
código. No app Android, entre com **e-mail e código**: Google, GitHub, Apple e Microsoft não voltam
para este app. O servidor modificado também precisa desse `.env` ao ser compilado, senão a máquina
perde o T3 Connect.

## App de Mac

`.github/workflows/fork-mac.yml` gera o DMG com nome (`T3 Code`) e identificador próprios,
para ficar ao lado do app oficial. Os dois usam os mesmos dados em `~/.t3`: abra um de cada vez. Ele
não se atualiza sozinho e não é notarizado pela Apple.

## Servidor

`fork/server.sh <pasta>` compila o servidor desta máquina sobre uma cópia do runtime oficial da mesma
versão. Ele não instala nada.

`fork/install-server.sh <pasta>` instala e reinicia o T3 Code, interrompendo as conversas em
andamento. Os arquivos oficiais ficam em `~/.local/share/t3code-fork`, e `--restore` volta para eles.
Atualizar o T3 Code pelo próprio app instala a versão oficial, sem os artefatos.

## Assinatura do APK

O Android só atualiza um app assinado com a mesma chave. Ela fica nos segredos
`FORK_ANDROID_KEYSTORE_BASE64` (PKCS12, alias `fork`) e `FORK_ANDROID_KEYSTORE_PASSWORD` do
repositório. Guarde uma cópia: sem ela, é preciso desinstalar o app antes de instalar outro.
