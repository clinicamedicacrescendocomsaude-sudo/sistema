# Sistema do consultório · Dra. Dalila Soares · Pediatria

Cadastro de responsáveis e pacientes e emissão de NFS-e pelo Emissor Nacional, com o certificado A1 do consultório.
Mesma arquitetura do sistema Barbosa & Biondi:

| Parte | Onde roda | Arquivos |
|---|---|---|
| Tela | GitHub Pages | `index.html`, `estilo.css`, `app.js`, `danfse.js`, `config.js` |
| Banco e login | Supabase | `supabase/schema.sql` |
| Servidor (pedido de emissão, cancelamento, convites) | Supabase Edge Function `nfse` | `supabase/functions/nfse/index.ts` |
| Robô de emissão (guarda o A1, assina e envia) | GitHub Actions | `robo/`, `.github/workflows/nfse-emitir.yml` |

Nenhum dado de paciente fica neste repositório. O log do robô não imprime dados pessoais.

## Implantação (todas as contas com o e-mail do consultório)

1. **GitHub**: criar o repositório público `sistema` e subir estes arquivos. Em *Settings › Pages*, publicar a branch `main`.
2. **Supabase**: criar o projeto (região São Paulo).
   - SQL Editor: rodar `supabase/schema.sql` e cadastrar a titular:
     `insert into public.usuarios_autorizados (email, nome, titular) values ('EMAIL', 'Dra. Dalila Soares', true);`
   - Authentication › Sign In / Providers: desligar *Allow new users to sign up*.
   - Authentication › URL Configuration: *Site URL* = endereço do GitHub Pages.
   - Authentication › Users: *Invite user* com o e-mail da titular.
   - Edge Functions: criar a função `nfse` com o conteúdo de `index.ts`, com **Verify JWT desligado**.
   - Edge Functions › Secrets: `GH_REPO` = `usuario/sistema` e `GH_TOKEN` (passo 4).
3. **config.js**: colar a *Project URL* e a *Publishable key* do Supabase.
4. **Chave do GitHub** (fine-grained token, só este repositório, permissão *Actions: Read and write*), colada no Supabase como `GH_TOKEN`.
5. **Certificado A1** (segredos do repositório, *Settings › Secrets and variables › Actions*):
   - `NFSE_PFX_B64`: o arquivo .pfx em base64;
   - `NFSE_PFX_SENHA`: a senha.
6. Conferir com a contadora, em *Configurações*: código de tributação nacional (padrão 04.01.01) e % aproximado de tributos do Simples.
7. Emitir notas de teste (produção restrita). Conferidas, a titular passa para produção em *Configurações*.

Sem `config.js` preenchido, o sistema abre em modo demonstração, com dados fictícios.
