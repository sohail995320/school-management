import { useApp } from '../context';
import { Select, options } from './ui';
import type { Row } from '../../shared/types';
export function AcademicFilters({
  values,
  onChange,
  year = true,
}: {
  values: Row;
  onChange: (v: Row) => void;
  year?: boolean;
}) {
  const { data } = useApp();
  return (
    <>
      {year && (
        <Select
          label="Academic year"
          value={values.year_id || ''}
          options={options(data.years)}
          onChange={(v) => onChange({ ...values, year_id: v, page: 1 })}
        />
      )}
      <Select
        label="Class"
        value={values.class_id || ''}
        options={options(data.classes)}
        onChange={(v) => onChange({ ...values, class_id: v, section_id: '', page: 1 })}
      />
      <Select
        label="Section"
        value={values.section_id || ''}
        options={options(
          data.sections.filter((s) => !values.class_id || s.class_id === values.class_id),
        )}
        onChange={(v) => onChange({ ...values, section_id: v, page: 1 })}
      />
    </>
  );
}
