import type {
  ClassDefinitionPredicate, MethodDefinitionPredicate, MethodPredicate,
  RecipeFilePredicate,
  ReferencePredicate,
  TagEntryPredicate
} from "~~/graphql-requests/types/__generated__/graphql";
import {optional, parameters, type QueryType, queryType, renderAsTable} from "~/query/query-builder";
import {queryToPredicate} from "~/utils/query-utils";
import {classSearch, fieldSearch, methodSearch, usualRegistries} from "~/utils/autocomplete";
import {CLASSES_DEFINING_METHODS, METHOD_REFERENCES, METHODS_ANNOTATED} from "~~/graphql-requests/methods";
import {codeColumn, fileColumn, modColumn} from "~/components/table/results-table-api";
import {
  fileNamed,
  formatAnnotation,
  getClassSourceFileName,
  getRecipeSourceFileName, highlightingSelection,
  isMixinInjection, MIXIN_INJECTION_ANNOTATION_VALUE_COMPARATOR,
  sanitise
} from "~/utils/utils";
import {CLASSES_ANNOTATED, IMPLEMENTATIONS} from "~~/graphql-requests/classes";
import {GET_ENUM_EXTENSIONS, RECIPES} from "~~/graphql-requests/data_files";
import {booleanQueryParameter, predicateQueryParameter, stringQueryParameter} from "~/query/query-parameters";
import {buildTagContainmentTree, build} from "~/components/table/tags-containing.vue"
import TagsContaining from "~/components/table/tags-containing.vue"
import {FIELD_REFERENCES} from "~~/graphql-requests/fields";

export const METHOD_REFERENCES_QUERY = queryType(
    () => h('span', 'Query references to the given method.'),
    parameters<{
      class: string;
      method: string;
      filter: ReferencePredicate | undefined;
      indirectReferences: boolean | undefined;
    }>(params => ({
      class: stringQueryParameter({
        label: 'Class',
        placeholder: 'com.example.ExampleClass',
        autocomplete: classSearch(params.version)
      }),
      method: stringQueryParameter({
        label: 'Method',
        placeholder: 'exampleMethod',
        autocomplete: methodSearch(params.version, params.class)
      }),
      filter: optional(predicateQueryParameter({
        label: 'Filter',
        type: 'ReferencePredicate'
      })),
      indirectReferences: booleanQueryParameter({
        label: 'Include indirect references'
      })
    })),
    async (client, params) => {
      const methodNameSplit = params.method.value.split('(', 2)
      const predicate: MethodPredicate =
          params.method.value.startsWith('/') || methodNameSplit.length == 1 ? {
            name: queryToPredicate(params.method.value)
          } : {
            allOf: [
              {
                name: {
                  equals: methodNameSplit[0]
                }
              },
              {
                descriptor: {
                  equals: '(' + methodNameSplit[1]
                }
              }
            ]
          }

      return fetchWithVersion(client.apollo, METHOD_REFERENCES, {
        class: params.class.value!.replaceAll('.', '/'),
        methodFilter: predicate,
        filter: params.filter.value,
        includeInheritors: params.indirectReferences.value === true
      }, params.version.value)
          .then((result) => {
            if (result?.gameVersion?.class) {
              const response = result.gameVersion.class.methods?.flatMap(mtd =>
                  mtd.references.map(ref => ({
                    mod: ref.owner.mod,
                    cls: ref.owner.name,
                    mtd: mtd.name + mtd.descriptor,
                    _rm: mtd.name
                  }))
              ) ?? []

              if (result.gameVersion.class.inheritors) {
                response.push(...result.gameVersion.class.inheritors?.flatMap(inh => inh.methods.flatMap(mtd =>
                    mtd.references.map(ref => ({
                      mod: ref.owner.mod,
                      cls: ref.owner.name,
                      mtd: inh.name + '.' + mtd.name + mtd.descriptor,
                      _rm: mtd.name
                    })))))
              }

              return response
            }
            return []
          })
    },
    renderAsTable([
      modColumn({
        title: 'Mod',
        groupable: true,
        value: item => item.mod
      }),
      fileColumn({
        title: 'Class',
        groupable: true,
        value: item => item.cls,
        mod: item => item.mod,
        fileName: highlightingSelection(getClassSourceFileName, (item, line) => line.includes(`.${item._rm}(`))
      }),
      {
        title: 'Referenced Method',
        groupable: true,
        value: item => item.mtd,
      }
    ])
)

export const METHODS_ANNOTATED_QUERY = queryType(
    () => h('span', 'Query methods annotated with the given annotation.'),
    parameters<{
      annotation: string;
      filter: MethodDefinitionPredicate | undefined;
    }>(params => ({
      annotation: stringQueryParameter({
        label: 'Annotation',
        placeholder: 'com.example.ExampleAnnotation',
        autocomplete: classSearch(params.version)
      }),
      filter: optional(predicateQueryParameter({
        label: 'Filter',
        type: 'MethodDefinitionPredicate'
      }))
    })),
    async (client, params) => {
      const values = await client.fetchPaginated(METHODS_ANNOTATED, params.version, {
        predicate: params.filter.value,
        annotationPredicate: {
          type: {equals: params.annotation.value!.replaceAll('.', '/')}
        }
      }, data => (data.gameVersion?.methodDefinitions)!);
      return values.map(item => ({
        mod: item.class.mod,
        cls: item.class.name.replaceAll('/', '.'),
        mtd: item.name + item.descriptor,
        annotation: formatAnnotation(item.annotations[0]!.value as any, item.annotations[0]!.type)
      }));
    },
    renderAsTable([
      modColumn({
        title: 'Mod',
        groupable: true,
        value: item => item.mod
      }),
      fileColumn({
        title: 'Class',
        groupable: true,
        value: item => item.cls,
        mod: item => item.mod,
        fileName: getClassSourceFileName,
      }),
      {
        title: 'Method',
        value: item => item.mtd
      },
      codeColumn({
        title: 'Annotation',
        value: item => item.annotation
      })
    ])
)

export const FIELD_REFERENCES_QUERY = queryType(
    () => h('span', 'Query direct references to the given field.'),
    parameters<{
      class: string;
      field: string;
      filter: ReferencePredicate | undefined;
    }>(params => ({
      class: stringQueryParameter({
        label: 'Class',
        placeholder: 'com.example.ExampleClass',
        autocomplete: classSearch(params.version)
      }),
      field: stringQueryParameter({
        label: 'Field',
        placeholder: 'exampleField',
        autocomplete: fieldSearch(params.version, params.class)
      }),
      filter: optional(predicateQueryParameter({
        label: 'Filter',
        type: 'ReferencePredicate'
      }))
    })),
    async (client, params) => fetchWithVersion(client.apollo, FIELD_REFERENCES, {
      class: params.class.value!.replaceAll('.', '/'),
      fieldFilter: {
        name: queryToPredicate(params.field.value)
      },
      filter: params.filter.value
    }, params.version.value)
        .then((result) =>
            result?.gameVersion?.class?.fields?.flatMap(fld =>
                fld.references.map(ref => ({
                  mod: ref.owner.mod,
                  cls: ref.owner.name,
                  fld: fld.name,
                  _rf: params.field.value
                }))
            ) ?? []),

    renderAsTable([
      modColumn({
        title: 'Mod',
        groupable: true,
        value: item => item.mod
      }),
      fileColumn({
        title: 'Class',
        groupable: true,
        value: item => item.cls,
        mod: item => item.mod,
        fileName: highlightingSelection(getClassSourceFileName, (item, line) => line.includes(`.${item._rf}`))
      }),
      {
        title: 'Referenced Field',
        groupable: true,
        value: item => item.fld,
      }
    ])
)

export const CLASSES_ANNOTATED_QUERY = queryType(
    () => h('span', 'Query classes annotated with the given annotation.'),
    parameters<{
      annotation: string;
      filter: ClassDefinitionPredicate | undefined;
    }>(params => ({
      annotation: stringQueryParameter({
        label: 'Annotation',
        placeholder: 'com.example.ExampleAnnotation',
        autocomplete: classSearch(params.version)
      }),
      filter: optional(predicateQueryParameter({
        label: 'Filter',
        type: 'ClassDefinitionPredicate'
      }))
    })),
    async (client, params) => {
      const values = await client.fetchPaginated(CLASSES_ANNOTATED, params.version, {
        predicate: {
          allOf: sanitise([
            {
              anyAnnotation: {
                type: {equals: params.annotation.value!.replaceAll('.', '/')}
              }
            },
            params.filter.value
          ])
        },
        annotationPredicate: {
          type: {equals: params.annotation.value!.replaceAll('.', '/')}
        }
      }, data => (data.gameVersion?.classDefinitions)!);
      return values.map(item => ({
        mod: item.mod,
        cls: item.name.replaceAll('/', '.'),
        annotation: formatAnnotation(item.annotations[0]!.value! as any, item.annotations[0]!.type)
      }));
    },
    renderAsTable([
      modColumn({
        title: 'Mod',
        groupable: true,
        value: item => item.mod
      }),
      fileColumn({
        title: 'Class',
        value: item => item.cls,
        mod: item => item.mod,
        fileName: getClassSourceFileName
      }),
      codeColumn({
        title: 'Annotation',
        value: item => item.annotation
      })
    ])
)

export const IMPLEMENTATIONS_QUERY = queryType(
    () => h('span', 'Query implementations of the given class. To the greatest extent possible, indirect implementations (A extends B - which extends the class) will also be returned.'),
    parameters<{
      class: string;
    }>(params => ({
      class: stringQueryParameter({
        label: 'Class',
        placeholder: 'com.example.ExampleClass',
        autocomplete: classSearch(params.version)
      })
    })),
    (client, params) =>
        fetchWithVersion(client.apollo, IMPLEMENTATIONS, {
          class: params.class.value!.replaceAll('.', '/')
        }, params.version.value)
            .then(result =>
                result?.gameVersion?.class?.inheritors?.flatMap(inh =>
                    inh.definitions.map(def => (
                        {
                          mod: def.mod,
                          cls: inh.name.replaceAll('/', '.')
                        }
                    ))
                ) ?? []
            ),
    renderAsTable([
      modColumn({
        title: 'Mod',
        groupable: true,
        value: item => item.mod
      }),
      fileColumn({
        title: 'Class',
        value: item => item.cls,
        mod: item => item.mod,
        fileName: getClassSourceFileName
      })
    ])
)

export const CLASSES_DEFINING_METHODS_QUERY = queryType(
    () => h('span', 'Query classes that define methods matching the given name and/or descriptor'),
    parameters<{
      name: string | undefined;
      descriptor: string | undefined;
    }>(params => ({
      name: optional(stringQueryParameter({
        label: 'Method Name',
        placeholder: 'getSomething'
      })),
      descriptor: optional(stringQueryParameter({
        label: 'Method Descriptor',
        placeholder: '()V'
      }))
    })),
    async (client, params) => {
      const predicates: MethodDefinitionPredicate[] = []
      if (params.name.value) {
        predicates.push({name: queryToPredicate(params.name.value)})
      }
      if (params.descriptor.value) {
        predicates.push({descriptor: queryToPredicate(params.descriptor.value)})
      }
      const values = await client.fetchPaginated(CLASSES_DEFINING_METHODS, params.version, {
        methodFilter: {
          allOf: predicates
        }
      }, data => (data.gameVersion?.classDefinitions)!);
      return values.map(item => ({
        mod: item.mod,
        cls: item.name.replaceAll('/', '.'),
        m: item.methods.map(it => it.name)
      }));
    },
    renderAsTable([
      modColumn({
        title: 'Mod',
        groupable: true,
        value: item => item.mod
      }),
      fileColumn({
        title: 'Class',
        value: item => item.cls,
        mod: item => item.mod,
        fileName: highlightingSelection(getClassSourceFileName, (item, line) =>
            item.m.findIndex(met => line.includes(` ${met}(`)) >= 0)
      })
    ])
)


export const MIXINS_CLASS_QUERY = queryType(
    () => h('span', 'Query mixins targetting the given class.'),
    parameters<{
      clazz: string;
      filter: ClassDefinitionPredicate | undefined;
    }>(props => ({
      clazz: stringQueryParameter({
        label: 'Class',
        placeholder: 'com.example.ExampleClass',
        autocomplete: classSearch(props.version)
      }),
      filter: optional(predicateQueryParameter({
        label: 'Filter',
        type: 'ClassDefinitionPredicate'
      }))
    })),
    (client, params) =>
        client.fetchPaginated(CLASSES_ANNOTATED, params.version, {
          predicate: {
            allOf: sanitise([
              {
                anyAnnotation: {
                  allOf: [
                    {type: {equals: "org/spongepowered/asm/mixin/Mixin"}},
                    {
                      value: {
                        anyOf: [
                          {pathExists: `$.value ? (@ == "${params.clazz.value!.replaceAll('.', '/')}")`},
                          {pathExists: `$.targets ? (@ like_regex "${params.clazz.value!.replaceAll('.', '(\\.|/)')}$")`}
                        ]
                      }
                    }
                  ]
                }
              },
              params.filter.value
            ])
          },
          annotationPredicate: {type: {equals: "org/spongepowered/asm/mixin/Mixin"}}
        }, data => data.gameVersion?.classDefinitions!)
            .then((values) =>
                values.map(item => ({
                    mod: item.mod,
                    className: item.name.replaceAll('/', '.'),
                    injections: item.methods
                        .flatMap(m => m.annotations.filter(ann => isMixinInjection(ann.type)))
                        .map(ann => formatAnnotation(ann.value, ann.type, MIXIN_INJECTION_ANNOTATION_VALUE_COMPARATOR))
                        .join('\n')
                  }
                ))!
            ),
    renderAsTable([
      modColumn({
        title: 'Mod',
        groupable: true,
        value: item => item.mod
      }),
      fileColumn({
        title: 'Mixin Class',
        value: item => item.className,
        mod: item => item.mod,
        fileName: getClassSourceFileName
      }),
      codeColumn({
        title: 'Injections',
        value: item => item.injections
      })
    ])
)

export const MIXINS_PACKAGE_QUERY = queryType(
    () => h('span', 'Query mixins targetting classes in the given package. Subpackages are included.'),
    parameters<{
      package: string;
      filter: ClassDefinitionPredicate | undefined;
    }>(_ => ({
      package: stringQueryParameter({
        label: 'Package',
        placeholder: 'com.example'
      }),
      filter: optional(predicateQueryParameter({
        label: 'Filter',
        type: 'ClassDefinitionPredicate'
      }))
    })),
    (client, params) =>
        client.fetchPaginated(CLASSES_ANNOTATED, params.version, {
          predicate: {
            allOf: sanitise([
              {
                anyAnnotation: {
                  allOf: [
                    {type: {equals: "org/spongepowered/asm/mixin/Mixin"}},
                    {
                      value: {
                        anyOf: [
                          {pathExists: `$.value ? (@ like_regex "${params.package.value!.replaceAll('.', '/')}/.*")`},
                          {pathExists: `$.targets ? (@ like_regex "${params.package.value!.replaceAll('.', '(\\.|/)')}(\\.|/).*")`}
                        ]
                      }
                    }
                  ]
                }
              },
              params.filter.value
            ])
          },
          annotationPredicate: {type: {equals: "org/spongepowered/asm/mixin/Mixin"}}
        }, data => data.gameVersion?.classDefinitions!)
            .then((values) =>
                values.map(item => {
                  const value = item.annotations[0]!!.value!! as any;
                  return {
                    mod: item.mod,
                    className: item.name.replaceAll('/', '.'),
                    targets: ((value.value ?? value.targets) as string[]).join(', ').replaceAll('/', '.'),
                    injections: item.methods
                        .flatMap(m => m.annotations.filter(ann => isMixinInjection(ann.type)))
                        .map(ann => formatAnnotation(ann.value, ann.type, MIXIN_INJECTION_ANNOTATION_VALUE_COMPARATOR))
                        .join('\n')
                  }
                })!
            ),
    renderAsTable([
      modColumn({
        title: 'Mod',
        groupable: true,
        value: item => item.mod
      }),
      fileColumn({
        title: 'Mixin Class',
        value: item => item.className,
        mod: item => item.mod,
        fileName: getClassSourceFileName
      }),
      {
        title: 'Targets',
        groupable: true,
        value: item => item.targets
      },
      codeColumn({
        title: 'Injections',
        value: item => item.injections
      })
    ])
)

export const RECIPES_QUERY = queryType(
    () => h('span', 'Query recipes of the given type.'),
    parameters<{
      recipeType: string,
      filter: RecipeFilePredicate | undefined
    }>(_ => ({
      recipeType: stringQueryParameter({
        label: 'Recipe type',
        placeholder: 'minecraft:crafting_shaped'
      }),
      filter: optional(predicateQueryParameter({
        label: 'Filter',
        type: 'RecipeFilePredicate'
      }))
    })),
    (client, params) => client.fetchPaginated(RECIPES, params.version, {
      predicate: {
        allOf: sanitise([
          {
            type: queryToPredicate(params.recipeType.value)
          },
          params.filter.value
        ])
      }
    }, data => data.gameVersion?.recipes!)
        .then((values) =>
            values!.map(entry => (
                {
                  mod: entry.mod,
                  name: entry.name,
                  recipe: JSON.stringify(entry.recipe, null, 2),
                  tp: entry.type
                }
            ))
        ),
    renderAsTable([
      modColumn({
        title: 'Mod',
        groupable: true,
        value: item => item.mod
      }),
      fileColumn({
        title: 'Recipe name',
        value: item => item.name,
        mod: item => item.mod,
        fileName: getRecipeSourceFileName
      }),
      {
        title: 'Recipe type',
        value: item => item.tp,
        groupable: true
      },
      codeColumn({
        title: 'Recipe content',
        language: 'json',
        value: item => item.recipe
      })
    ])
)

export const TAGS_CONTAINING_QUERY = queryType(
    () => h('span', 'Build a tree of all the tags containing the given element.'),
    parameters<{
      registry: string;
      object: string;
      filter: TagEntryPredicate | undefined;
    }>(_ => ({
      registry: stringQueryParameter({
        label: 'Registry',
        placeholder: 'minecraft:item',
        autocomplete: usualRegistries()
      }),
      object: stringQueryParameter({
        label: 'Element',
        placeholder: 'minecraft:oak_planks'
      }),
      filter: optional(predicateQueryParameter({
        label: 'Filter',
        type: 'TagEntryPredicate'
      }))
    })),
    (client, params) => buildTagContainmentTree(client, params.registry.value, params.filter.value, [params.object.value])
        .then(res => [
          {
            title: params.object.value,
            root: true,
            children: res[0]!!.get(params.object.value)!!.map(e => build(e, 0, res))
          }
        ]),
    (_, params, data) => defineComponent({
      setup() {
        return () => h(TagsContaining, {
          registry: params.registry.value,
          object: params.object.value,
          graph: data.value
        })
      }
    })
)

export const ENUM_EXTENSIONS_QUERY = queryType(
    () => h('span', 'Query NeoForge enum extensions for the given enum.'),
    parameters<{
      enum: string;
    }>(params => ({
      enum: stringQueryParameter({
        label: 'Enum',
        placeholder: 'com.example.ExampleEnum',
        autocomplete: classSearch(params.version)
      })
    })),
    async (client, params) => client.fetchPaginated(
        GET_ENUM_EXTENSIONS, params.version,
        {
          enum: params.enum.value!.replaceAll('.', '/')
        },
        data => data.gameVersion!.enumExtensions
    ).then(data => data.map(value => ({
      mod: value.mod,
      name: value.name,
      constructor: value.constructor,
      parameters: Array.isArray(value.parameters)
        ? `(${value.parameters.join(', ')})`
        : `${value.parameters.class?.replaceAll('/', '.')}.${value.parameters.field ?? value.parameters.method}`,
      parametersClass: value.parameters.class
    }))),
    renderAsTable([
      modColumn({
        title: 'Mod',
        groupable: true,
        value: item => item.mod
      }),
      fileColumn({
        title: 'Extension name',
        value: item => item.name,
        mod: item => item.mod,
        fileName: (_, item) => item.mod.enumExtensionsFile ? fileNamed(item.mod.enumExtensionsFile) : null
      }),
      {
        title: 'Constructor',
        groupable: true,
        value: item => item.constructor
      },
      fileColumn({
        title: 'Parameters',
        value: item => item.parameters,
        mod: item => item.mod,
        fileName: (_, item) => item.parametersClass ? getClassSourceFileName(item.parametersClass) : null
      })
    ])
)

export const QUERIES: {
  group: string
  path: string
  icon: string
  queries: {
    name: string
    path: string
    query: QueryType<any, any>
  }[]
}[] = [
  {
    group: 'Classes',
    path: 'classes',
    icon: 'mdi-language-java',
    queries: [
      {
        name: 'Annotated Classes',
        path: 'annotated-classes',
        query: CLASSES_ANNOTATED_QUERY
      },
      {
        name: 'Annotated Methods',
        path: 'annotated-methods',
        query: METHODS_ANNOTATED_QUERY
      },

      {
        name: 'Implementations',
        path: 'implementations',
        query: IMPLEMENTATIONS_QUERY
      },
      {
        name: 'Field References',
        path: 'field-references',
        query: FIELD_REFERENCES_QUERY
      },
      {
        name: 'Method References',
        path: 'method-references',
        query: METHOD_REFERENCES_QUERY
      },

      {
        name: 'Classes defining Methods',
        path: 'classes-defining-methods',
        query: CLASSES_DEFINING_METHODS_QUERY
      }
    ]
  },
  {
    group: 'Mixins',
    path: 'mixin',
    icon: 'mdi-puzzle-outline',
    queries: [
      {
        name: 'Mixins targetting Class',
        path: 'mixins-class',
        query: MIXINS_CLASS_QUERY
      },
      {
        name: 'Mixins targetting Classes in Package',
        path: 'mixins-package',
        query: MIXINS_PACKAGE_QUERY
      }
    ]
  },
  {
    group: 'Data Files',
    path: 'data-files',
    icon: 'mdi-file-document-outline',
    queries: [
      {
        name: 'Recipes',
        path: 'recipes',
        query: RECIPES_QUERY
      }
    ]
  },
  {
    group: 'Tags',
    path: 'tags',
    icon: 'mdi-tag-outline',
    queries: [
      {
        name: 'Tags containing element',
        path: 'containing',
        query: TAGS_CONTAINING_QUERY
      }
    ]
  },
  {
    group: 'NeoForge',
    path: 'neoforge',
    icon: 'mdi-anvil',
    queries: [
      {
        name: 'Enum Extensions',
        path: 'enum-extensions',
        query: ENUM_EXTENSIONS_QUERY
      }
    ]
  }
]
