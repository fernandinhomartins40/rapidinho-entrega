'use client';

import { startTransition, useActionState } from 'react';
import Link from 'next/link';
import { lerOrigemDoAnuncio } from '@rapidinho/shared';
import { Button, Card, CardContent, Input, Label } from '@rapidinho/ui';
import { cadastrarLoja } from './actions';
import { ACTION_IDLE } from '@/lib/action-state';
import { CampoDeTelefoneConfirmado } from '@/components/campo-de-telefone-confirmado';

export function FormularioDeCadastro({
  cidades,
  categorias,
}: {
  cidades: { id: string; name: string; state: string }[];
  categorias: { id: string; name: string }[];
}) {
  const [estado, acao, pendente] = useActionState(cadastrarLoja, ACTION_IDLE);

  if (estado.ok) {
    return (
      <Card className="border-success mt-6">
        <CardContent className="pt-6">
          <p className="text-success font-bold">Tudo certo!</p>
          <p className="mt-2 leading-relaxed">{estado.message}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <form
      // onSubmit, e não `action`: com `action` o React limpa o formulário
      // quando a ação termina, e um erro do servidor (CPF repetido, e-mail em
      // uso) apagava os 13 campos que o lojista acabou de digitar.
      onSubmit={(evento) => {
        evento.preventDefault();
        const dados = new FormData(evento.currentTarget);
        const origem = lerOrigemDoAnuncio();
        if (origem.fbc) dados.set('fbc', origem.fbc);
        if (origem.campanha) dados.set('campanha', origem.campanha);
        startTransition(() => acao(dados));
      }}
      className="mt-6 space-y-4"
    >
      <div>
        <Label htmlFor="nome" required>
          Nome da loja
        </Label>
        <Input id="nome" name="nome" required error={estado.fieldErrors?.nome} />
      </div>

      <div>
        <Label htmlFor="documento" required>
          CPF ou CNPJ
        </Label>
        <Input
          id="documento"
          name="documento"
          inputMode="numeric"
          required
          error={estado.fieldErrors?.documento}
        />
        {/* MEI sem CNPJ é a realidade da maioria no interior. */}
        <p className="text-muted-foreground mt-1 text-sm">Pode ser o seu CPF, se você é MEI.</p>
      </div>

      <div>
        <Label htmlFor="responsavel" required>
          Seu nome
        </Label>
        <Input
          id="responsavel"
          name="responsavel"
          required
          error={estado.fieldErrors?.responsavel}
        />
      </div>

      <div>
        <CampoDeTelefoneConfirmado
          rotulo="Celular (WhatsApp)"
          erroDoTelefone={estado.fieldErrors?.telefone}
          erroDoCodigo={estado.fieldErrors?.codigo}
        />
        <p className="text-muted-foreground mt-1 text-sm">
          É por aqui que você recebe os avisos dos pedidos.
        </p>
      </div>

      <div>
        <Label htmlFor="email" required>
          E-mail
        </Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          error={estado.fieldErrors?.email}
        />
        <p className="text-muted-foreground mt-1 text-sm">
          Com ele e a senha abaixo você entra no painel da loja.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="senha" required>
            Senha
          </Label>
          <Input
            id="senha"
            name="senha"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            error={estado.fieldErrors?.senha}
          />
        </div>
        <div>
          <Label htmlFor="confirmacao" required>
            Repita a senha
          </Label>
          <Input
            id="confirmacao"
            name="confirmacao"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            error={estado.fieldErrors?.confirmacao}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="cityId" required>
            Cidade
          </Label>
          <select
            id="cityId"
            name="cityId"
            required
            className="border-input min-h-touch w-full rounded-lg border px-3"
          >
            {cidades.map((cidade) => (
              <option key={cidade.id} value={cidade.id}>
                {cidade.name}/{cidade.state}
              </option>
            ))}
          </select>
          <Link
            href="/minha-cidade"
            className="text-primary-text mt-1 inline-block text-xs font-semibold"
          >
            Minha cidade não está na lista
          </Link>
        </div>

        <div>
          <Label htmlFor="categoryId">Tipo de loja</Label>
          <select
            id="categoryId"
            name="categoryId"
            className="border-input min-h-touch w-full rounded-lg border px-3"
            defaultValue=""
          >
            <option value="">Escolher depois</option>
            {categorias.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <div>
          <Label htmlFor="rua" required>
            Rua
          </Label>
          <Input id="rua" name="rua" required error={estado.fieldErrors?.rua} />
        </div>
        <div>
          <Label htmlFor="numero">Número</Label>
          <Input id="numero" name="numero" placeholder="Se tiver" />
        </div>
      </div>

      <div>
        <Label htmlFor="bairro" required>
          Bairro
        </Label>
        <Input id="bairro" name="bairro" required error={estado.fieldErrors?.bairro} />
      </div>

      <div>
        <Label htmlFor="referencia">Ponto de referência</Label>
        <Input id="referencia" name="referencia" placeholder="Ex.: ao lado do posto" />
      </div>

      {estado.message && !estado.ok ? (
        <p role="alert" className="text-destructive font-medium">
          {estado.message}
        </p>
      ) : null}

      <Button type="submit" size="lg" block disabled={pendente}>
        {pendente ? 'Enviando…' : 'Enviar cadastro'}
      </Button>

      <p className="text-muted-foreground text-sm leading-relaxed">
        Ao enviar você aceita os{' '}
        <Link href="/termos" target="_blank" className="underline">
          termos de uso
        </Link>{' '}
        e a{' '}
        <Link href="/privacidade" target="_blank" className="underline">
          política de privacidade
        </Link>{' '}
        da plataforma.
      </p>
    </form>
  );
}
