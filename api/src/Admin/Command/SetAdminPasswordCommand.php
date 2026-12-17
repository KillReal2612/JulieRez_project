<?php

declare(strict_types=1);

namespace App\Admin\Command;

use App\Entity\AdminUser;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/**
 * Создать пользователя админки или сменить ему пароль. Пароль вводится скрыто, в историю shell не попадает.
 *   php bin/console app:admin:set-password julia
 */
#[AsCommand(name: 'app:admin:set-password', description: 'Создать пользователя админки или сменить пароль')]
final class SetAdminPasswordCommand extends Command
{
    public const MIN_LENGTH = 16;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly UserPasswordHasherInterface $hasher,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addArgument('login', InputArgument::REQUIRED, 'Логин: латиница, цифры, точка, дефис, подчёркивание');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $login = (string) $input->getArgument('login');
        if (!preg_match('/^[a-z0-9._-]{3,64}$/', $login)) {
            $io->error('Логин: 3–64 символа, строчная латиница, цифры, точка, дефис, подчёркивание.');

            return Command::INVALID;
        }

        $password = (string) $io->askHidden(\sprintf('Пароль (не короче %d символов)', self::MIN_LENGTH));
        if (mb_strlen($password) < self::MIN_LENGTH) {
            $io->error(\sprintf('Пароль короче %d символов.', self::MIN_LENGTH));

            return Command::INVALID;
        }
        if ($password !== (string) $io->askHidden('Повторите пароль')) {
            $io->error('Пароли не совпали.');

            return Command::INVALID;
        }

        $user = $this->em->getRepository(AdminUser::class)->findOneBy(['login' => $login]);
        $created = null === $user;
        $user ??= new AdminUser($login);
        $user->setPassword($this->hasher->hashPassword($user, $password));
        $this->em->persist($user);
        $this->em->flush();

        $io->success($created ? "Пользователь {$login} создан." : "Пароль {$login} изменён.");

        return Command::SUCCESS;
    }
}
