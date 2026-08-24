type Props = {
  day: string;
  night: string;
  tint?: boolean;
};

export const DayNightBackground = ({ day, night, tint = false }: Props) => (
  <>
    <div
      className="pointer-events-none fixed inset-0 -z-10 bg-cover bg-center bg-no-repeat dark:hidden"
      style={{ backgroundImage: `url('${day}')` }}
    />
    <div
      className="pointer-events-none fixed inset-0 -z-10 hidden bg-cover bg-center bg-no-repeat dark:block"
      style={{ backgroundImage: `url('${night}')` }}
    />
    {tint && (
      <div className="pointer-events-none fixed inset-0 -z-10 bg-white/20 dark:bg-black/30" />
    )}
  </>
)
